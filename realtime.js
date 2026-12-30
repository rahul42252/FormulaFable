(function (global) {
  const SUPABASE_CFG = global.FORMULA_FABLE_SUPABASE || {
    url: "https://tcxnzzggcytocposhvje.supabase.co",
    anonKey: "sb_publishable_CLAE0Il0hd0KGSdhDniBVQ_C6jn9F9i",
  };
  const SUPABASE_URL = SUPABASE_CFG.url;
  const SUPABASE_ANON_KEY = SUPABASE_CFG.anonKey;
  const LOBBY_TOPIC = "realtime:ff-lobby";
  const DB_TOPIC = "realtime:ff-user-db";
  const CONFIG_TOPIC = "realtime:ff-app-config";

  const tabId = `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  let ws = null;
  let refCounter = 1;
  let heartbeatTimer = null;
  let reconnectTimer = null;
  let reconnectAttempts = 0;
  // Supabase Realtime allows 5 presence calls per client per 30 seconds.
  // Reserve one call for unexpected rejoin and stay conservatively below
  // that rolling window across both room and lobby topics.
  const PRESENCE_WINDOW_MS = 31000;
  const PRESENCE_BUDGET = 4;
  let presenceTimes = [];
  const pendingPresence = new Map();
  const sentPresenceSignatures = new Map();
  let presenceFlushTimer = null;
  const topicRejoinTimers = new Map();
  let lobbyJoinRef = null;
  let roomJoinRef = null;

  let lobbyJoined = false;
  let lobbyPresenceState = {};
  let lobbyUserMeta = { name: "Guest", isLoggedIn: false, status: "Exploring", userId: null };

  let currentRoomTopic = null;
  let currentRoomCode = null;
  let roomJoined = false;
  let roomPresenceState = {};
  let roomUserMeta = null;

  let authAccessToken = null;
  let dbJoined = false;
  let dbJoinRef = null;

  const lobbyListeners = new Set();
  const chatListeners = new Set();
  const lobbyChatSyncListeners = new Set();
  const roomListeners = new Set();
  const roomEventListeners = new Set();
  const dbChangeListeners = new Set();
  const appConfigListeners = new Set();
  const modPingListeners = new Set();

  function nextRef() {
    refCounter += 1;
    return String(refCounter);
  }

  function wsUrl() {
    const base = SUPABASE_URL.replace(/^http/, "ws").replace(/\/+$/, "");
    return `${base}/realtime/v1/websocket?apikey=${encodeURIComponent(SUPABASE_ANON_KEY)}&vsn=1.0.0`;
  }

  function sendPacket(packet) {
    if (!ws || ws.readyState !== 1) return false;
    try {
      ws.send(JSON.stringify(packet));
      return true;
    } catch {
      return false;
    }
  }

  function applyPresenceState(target, payload) {
    const next = {};
    if (payload && typeof payload === "object") {
      Object.entries(payload).forEach(([k, val]) => {
        if (val && Array.isArray(val.metas) && val.metas.length > 0) {
          next[k] = { metas: val.metas.slice() };
        }
      });
    }
    return next;
  }

  function applyPresenceDiff(current, diff) {
    const next = { ...current };
    if (diff && diff.leaves && typeof diff.leaves === "object") {
      Object.entries(diff.leaves).forEach(([k, val]) => {
        const leaveRefs = new Set((val && Array.isArray(val.metas) ? val.metas : []).map((m) => m.phx_ref));
        const existing = next[k] && Array.isArray(next[k].metas) ? next[k].metas : [];
        const remaining = existing.filter((m) => !leaveRefs.has(m.phx_ref));
        if (remaining.length > 0) {
          next[k] = { metas: remaining };
        } else {
          delete next[k];
        }
      });
    }
    if (diff && diff.joins && typeof diff.joins === "object") {
      Object.entries(diff.joins).forEach(([k, val]) => {
        const incoming = val && Array.isArray(val.metas) ? val.metas : [];
        const existing = next[k] && Array.isArray(next[k].metas) ? next[k].metas : [];
        const byRef = new Map();
        existing.forEach((m) => {
          if (m && m.phx_ref) byRef.set(m.phx_ref, m);
        });
        incoming.forEach((m) => {
          if (m && m.phx_ref) byRef.set(m.phx_ref, m);
        });
        const merged = Array.from(byRef.values());
        if (merged.length > 0) {
          next[k] = { metas: merged };
        }
      });
    }
    return next;
  }

  function flattenPresence(stateMap, dedupeByUserId = false) {
    const out = [];
    const seenUsers = new Set();
    Object.entries(stateMap || {}).forEach(([key, entry]) => {
      const metas = entry && Array.isArray(entry.metas) ? entry.metas : [];
      const latest = metas[metas.length - 1];
      if (!latest) return;
      const uid = latest.userId || key;
      if (dedupeByUserId && seenUsers.has(uid)) return;
      if (dedupeByUserId) seenUsers.add(uid);
      out.push({ key, ...latest });
    });
    return out;
  }

  function notifyLobby() {
    const players = flattenPresence(lobbyPresenceState, true);
    const snapshot = {
      connected: Boolean(ws && ws.readyState === 1 && lobbyJoined),
      count: Math.max(players.length, lobbyJoined ? 1 : 0),
      players,
    };
    lobbyListeners.forEach((cb) => {
      try {
        cb(snapshot);
      } catch {
        // Ignore listener errors
      }
    });
  }

  function notifyRoomPresence() {
    const players = flattenPresence(roomPresenceState, false);
    const snapshot = {
      roomCode: currentRoomCode,
      joined: roomJoined,
      players,
    };
    roomListeners.forEach((cb) => {
      try {
        cb(snapshot);
      } catch {
        // Ignore listener errors
      }
    });
  }

  function joinChannel(topic, presenceKey) {
    const ref = nextRef();
    if (topic === LOBBY_TOPIC) lobbyJoinRef = ref;
    if (topic === currentRoomTopic) roomJoinRef = ref;
    sentPresenceSignatures.delete(topic);
    return sendPacket({
      topic,
      event: "phx_join",
      payload: {
        config: {
          broadcast: { self: true },
          presence: { key: presenceKey || tabId },
        },
      },
      ref,
    });
  }

  function prunePresenceBudget() {
    presenceTimes = presenceTimes.filter(t => Date.now() - t < PRESENCE_WINDOW_MS);
  }

  function joinedPresenceTopic(topic) {
    return topic === LOBBY_TOPIC ? lobbyJoined : topic === currentRoomTopic && roomJoined;
  }

  function flushPresence() {
    if (presenceFlushTimer) global.clearTimeout(presenceFlushTimer);
    presenceFlushTimer = null;
    if (!ws || ws.readyState !== 1) return;
    prunePresenceBudget();

    // Register new channels first, with room registration ahead of status
    // refreshes. Only the latest unsent snapshot for each topic is retained.
    const ready = [...pendingPresence.entries()].filter(([topic]) => joinedPresenceTopic(topic))
      .sort(([a], [b]) =>
        Number(sentPresenceSignatures.has(a)) - Number(sentPresenceSignatures.has(b)) ||
        Number(b === currentRoomTopic) - Number(a === currentRoomTopic));
    for (const [topic, entry] of ready) {
      if (presenceTimes.length >= PRESENCE_BUDGET) break;
      pendingPresence.delete(topic);
      if (sentPresenceSignatures.get(topic) === entry.signature) continue;
      const sent = sendPacket({
        topic,
        event: "presence",
        payload: {
          type: "presence",
          event: "track",
          payload: { ...entry.meta, tabId, updatedAt: Date.now() },
        },
        ref: nextRef(),
      });
      if (sent) {
        presenceTimes.push(Date.now());
        sentPresenceSignatures.set(topic, entry.signature);
      } else {
        pendingPresence.set(topic, entry);
      }
    }
    if ([...pendingPresence.keys()].some(joinedPresenceTopic)) {
      const delay = presenceTimes.length >= PRESENCE_BUDGET
        ? Math.max(100, PRESENCE_WINDOW_MS - (Date.now() - presenceTimes[0]) + 100)
        : 1000;
      presenceFlushTimer = global.setTimeout(flushPresence, delay);
    }
  }

  function trackPresence(topic, meta) {
    const signature = JSON.stringify(meta);
    if (sentPresenceSignatures.get(topic) === signature) {
      pendingPresence.delete(topic);
      return true;
    }
    pendingPresence.set(topic, { meta: { ...meta }, signature });
    flushPresence();
    return true;
  }

  function cancelTopicRejoin(topic) {
    const timer = topicRejoinTimers.get(topic);
    if (timer) global.clearTimeout(timer);
    topicRejoinTimers.delete(topic);
  }

  function scheduleTopicRejoin(topic) {
    if (topicRejoinTimers.has(topic)) return;
    prunePresenceBudget();
    const delay = presenceTimes.length >= PRESENCE_BUDGET
      ? Math.max(2000, PRESENCE_WINDOW_MS - (Date.now() - presenceTimes[0]) + 250)
      : 2000;
    topicRejoinTimers.set(topic, global.setTimeout(() => {
      topicRejoinTimers.delete(topic);
      if (!ws || ws.readyState !== 1) return;
      if (topic === LOBBY_TOPIC && !lobbyJoined) {
        joinChannel(topic, lobbyUserMeta.userId || tabId);
      } else if (topic === currentRoomTopic && !roomJoined) {
        joinChannel(topic, tabId);
      }
    }, delay));
  }

  function handlePresenceChannelClose(topic) {
    if (topic === LOBBY_TOPIC) {
      lobbyJoined = false;
      lobbyJoinRef = null;
      lobbyPresenceState = {};
      notifyLobby();
    } else if (topic === currentRoomTopic) {
      roomJoined = false;
      roomJoinRef = null;
      roomPresenceState = {};
      notifyRoomPresence();
    }
    sentPresenceSignatures.delete(topic);
    scheduleTopicRejoin(topic);
  }

  function startHeartbeat() {
    stopHeartbeat();
    heartbeatTimer = global.setInterval(() => {
      sendPacket({ topic: "phoenix", event: "heartbeat", payload: {}, ref: nextRef() });
    }, 25000);
  }

  function stopHeartbeat() {
    if (heartbeatTimer) {
      global.clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  function scheduleReconnect() {
    if (reconnectTimer) return;
    const delay = Math.min(15000, 1200 * Math.pow(1.6, reconnectAttempts));
    reconnectAttempts += 1;
    reconnectTimer = global.setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  }

  function handleMessage(rawData) {
    let msg;
    try {
      msg = JSON.parse(rawData);
    } catch {
      return;
    }
    if (!msg || !msg.topic) return;

    if (msg.topic === LOBBY_TOPIC) {
      if (msg.event === "phx_close" || msg.event === "phx_error" ||
          (msg.event === "system" && msg.payload?.status === "error")) {
        handlePresenceChannelClose(LOBBY_TOPIC);
        return;
      }
      if (msg.event === "phx_reply" && msg.ref === lobbyJoinRef && msg.payload?.status === "error") {
        handlePresenceChannelClose(LOBBY_TOPIC);
        return;
      }
      if (msg.event === "phx_reply" && msg.ref === lobbyJoinRef && msg.payload?.status === "ok" && !lobbyJoined) {
        lobbyJoined = true;
        cancelTopicRejoin(LOBBY_TOPIC);
        trackPresence(LOBBY_TOPIC, lobbyUserMeta);
        notifyLobby();
      } else if (msg.event === "presence_state") {
        lobbyPresenceState = applyPresenceState(lobbyPresenceState, msg.payload);
        notifyLobby();
      } else if (msg.event === "presence_diff") {
        lobbyPresenceState = applyPresenceDiff(lobbyPresenceState, msg.payload);
        notifyLobby();
      } else if (msg.event === "broadcast" && msg.payload) {
        const evName = msg.payload.event;
        const evPayload = msg.payload.payload;
        if (evName === "chat" && evPayload) {
          chatListeners.forEach((cb) => {
            try {
              cb(evPayload, "global");
            } catch {
              // Ignore listener errors
            }
          });
        } else if (evName === "mod_sync_ping" && evPayload) {
          modPingListeners.forEach((cb) => {
            try {
              cb(evPayload);
            } catch {
              // Ignore listener errors
            }
          });
        } else if ((evName === "chat_sync_request" || evName === "chat_history_sync") && evPayload) {
          lobbyChatSyncListeners.forEach((cb) => {
            try {
              cb(evName, evPayload);
            } catch {
              // Ignore listener errors
            }
          });
        }
      }
      return;
    }

    if (currentRoomTopic && msg.topic === currentRoomTopic) {
      if (msg.event === "phx_close" || msg.event === "phx_error" ||
          (msg.event === "system" && msg.payload?.status === "error")) {
        handlePresenceChannelClose(currentRoomTopic);
        return;
      }
      if (msg.event === "phx_reply" && msg.ref === roomJoinRef && msg.payload?.status === "error") {
        handlePresenceChannelClose(currentRoomTopic);
        return;
      }
      if (msg.event === "phx_reply" && msg.ref === roomJoinRef && msg.payload?.status === "ok" && !roomJoined) {
        roomJoined = true;
        cancelTopicRejoin(currentRoomTopic);
        if (roomUserMeta) {
          trackPresence(currentRoomTopic, roomUserMeta);
        }
        notifyRoomPresence();
      } else if (msg.event === "presence_state") {
        roomPresenceState = applyPresenceState(roomPresenceState, msg.payload);
        notifyRoomPresence();
      } else if (msg.event === "presence_diff") {
        roomPresenceState = applyPresenceDiff(roomPresenceState, msg.payload);
        notifyRoomPresence();
      } else if (msg.event === "broadcast" && msg.payload) {
        const evName = msg.payload.event;
        const evPayload = msg.payload.payload;
        if (evName === "room_chat" && evPayload) {
          chatListeners.forEach((cb) => {
            try {
              cb(evPayload, "room");
            } catch {
              // Ignore listener errors
            }
          });
        } else if (evName) {
          roomEventListeners.forEach((cb) => {
            try {
              cb(evName, evPayload);
            } catch {
              // Ignore listener errors
            }
          });
        }
      }
      return;
    }

    if (msg.topic === DB_TOPIC) {
      if (msg.event === "phx_reply" && msg.payload && msg.payload.status === "ok") {
        dbJoined = true;
      } else if (msg.event === "postgres_changes" && msg.payload && msg.payload.data) {
        const d = msg.payload.data;
        dbChangeListeners.forEach((cb) => {
          try {
            cb(d.table, d.type, d.record || null, d.old_record || null);
          } catch {
            // Ignore listener errors
          }
        });
      }
      return;
    }

    if (msg.topic === CONFIG_TOPIC) {
      if (msg.event === "postgres_changes" && msg.payload && msg.payload.data) {
        const d = msg.payload.data;
        if (d.table === "app_config" && d.record && d.record.id === "global" && d.record.config) {
          appConfigListeners.forEach((cb) => {
            try {
              cb(d.record.config);
            } catch {
              // Ignore listener errors
            }
          });
        }
      }
    }
  }

  function joinDbChangesChannel() {
    if (!authAccessToken || !ws || ws.readyState !== 1) return false;
    const jRef = nextRef();
    dbJoinRef = jRef;
    dbJoined = false;
    return sendPacket({
      topic: DB_TOPIC,
      event: "phx_join",
      join_ref: jRef,
      payload: {
        config: {
          broadcast: { ack: false, self: false },
          presence: { key: "" },
          postgres_changes: [
            { event: "*", schema: "public", table: "friendships" },
            { event: "*", schema: "public", table: "duel_invites" },
            { event: "*", schema: "public", table: "player_progress" },
            { event: "*", schema: "public", table: "global_chat_messages" },
            { event: "*", schema: "public", table: "profiles" },
            { event: "INSERT", schema: "public", table: "moderation_actions" },
            { event: "*", schema: "public", table: "notifications" },
            { event: "*", schema: "public", table: "notification_reads" },
            { event: "*", schema: "public", table: "notification_settings" },
            { event: "INSERT", schema: "public", table: "admin_actions" },
          ],
        },
        access_token: authAccessToken,
      },
      ref: jRef,
    });
  }

  function leaveDbChangesChannel() {
    if (ws && ws.readyState === 1 && (dbJoined || dbJoinRef)) {
      sendPacket({
        topic: DB_TOPIC,
        event: "phx_leave",
        payload: {},
        ref: nextRef(),
      });
    }
    dbJoined = false;
    dbJoinRef = null;
  }

  function connect() {
    if (typeof global.WebSocket !== "function") return false;
    if (ws && (ws.readyState === 0 || ws.readyState === 1)) return true;

    try {
      ws = new global.WebSocket(wsUrl());
    } catch {
      scheduleReconnect();
      return false;
    }

    ws.onopen = () => {
      reconnectAttempts = 0;
      lobbyJoined = false;
      roomJoined = false;
      dbJoined = false;
      startHeartbeat();
      joinChannel(LOBBY_TOPIC, lobbyUserMeta.userId || tabId);
      sendPacket({
        topic: CONFIG_TOPIC,
        event: "phx_join",
        payload: {
          config: {
            broadcast: { ack: false, self: false },
            presence: { key: "" },
            postgres_changes: [{ event: "*", schema: "public", table: "app_config" }],
          },
          access_token: SUPABASE_ANON_KEY,
        },
        ref: nextRef(),
      });
      if (currentRoomTopic) {
        joinChannel(currentRoomTopic, tabId);
      }
      if (authAccessToken) {
        joinDbChangesChannel();
      }
    };

    ws.onmessage = (ev) => {
      handleMessage(ev.data);
    };

    ws.onclose = () => {
      if(currentRoomTopic) global.dispatchEvent(new Event("ff:room-connection-lost"));
      stopHeartbeat();
      if (presenceFlushTimer) global.clearTimeout(presenceFlushTimer);
      presenceFlushTimer = null;
      pendingPresence.clear();
      sentPresenceSignatures.clear();
      for (const topic of [...topicRejoinTimers.keys()]) cancelTopicRejoin(topic);
      lobbyJoined = false;
      roomJoined = false;
      dbJoined = false;
      lobbyJoinRef = null;
      roomJoinRef = null;
      lobbyPresenceState = {};
      roomPresenceState = {};
      notifyLobby();
      notifyRoomPresence();
      scheduleReconnect();
    };

    ws.onerror = () => {
      // onclose handles reconnect cleanly
    };

    return true;
  }

  function setLobbyUser(meta) {
    lobbyUserMeta = {
      name: String((meta && meta.name) || "Guest").slice(0, 28),
      isLoggedIn: Boolean(meta && meta.isLoggedIn),
      status: String((meta && meta.status) || "Exploring").slice(0, 32),
      userId: (meta && meta.userId) || null,
    };
    if (!ws || ws.readyState !== 1) {
      connect();
      return;
    }
    if (lobbyJoined) {
      trackPresence(LOBBY_TOPIC, lobbyUserMeta);
    }
  }

  function sendGlobalChat(chatPayload) {
    connect();
    return sendPacket({
      topic: LOBBY_TOPIC,
      event: "broadcast",
      payload: {
        type: "broadcast",
        event: "chat",
        payload: chatPayload,
      },
      ref: nextRef(),
    });
  }

  function requestGlobalChatSync() {
    if (!ws || ws.readyState !== 1) return false;
    return sendPacket({
      topic: LOBBY_TOPIC,
      event: "broadcast",
      payload: {
        type: "broadcast",
        event: "chat_sync_request",
        payload: { requesterTabId: tabId, ts: Date.now() },
      },
      ref: nextRef(),
    });
  }

  function sendGlobalChatHistory(targetTabId, messages) {
    if (!ws || ws.readyState !== 1 || !Array.isArray(messages) || messages.length === 0) return false;
    return sendPacket({
      topic: LOBBY_TOPIC,
      event: "broadcast",
      payload: {
        type: "broadcast",
        event: "chat_history_sync",
        payload: { targetTabId, messages: messages.slice(-60) },
      },
      ref: nextRef(),
    });
  }

  function joinRoom(roomCode, userMeta) {
    const cleanCode = String(roomCode || "ARENA").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 12) || "ARENA";
    const nextTopic = `realtime:ff-room-${cleanCode}`;
    if (currentRoomTopic && currentRoomTopic !== nextTopic) {
      leaveRoom();
    }
    currentRoomCode = cleanCode;
    currentRoomTopic = nextTopic;
    roomUserMeta = { ...(userMeta || {}), tabId };
    roomPresenceState = {};
    roomJoined = false;
    connect();
    if (ws && ws.readyState === 1) {
      joinChannel(currentRoomTopic, tabId);
    }
    notifyRoomPresence();
    return cleanCode;
  }

  function updateRoomPresence(meta) {
    if (!currentRoomTopic) return false;
    roomUserMeta = { ...(roomUserMeta || {}), ...(meta || {}), tabId };
    if (ws && ws.readyState === 1 && roomJoined) {
      return trackPresence(currentRoomTopic, roomUserMeta);
    }
    return false;
  }

  function leaveRoom() {
    if (currentRoomTopic) {
      cancelTopicRejoin(currentRoomTopic);
      pendingPresence.delete(currentRoomTopic);
      sentPresenceSignatures.delete(currentRoomTopic);
    }
    if (currentRoomTopic && ws && ws.readyState === 1) {
      sendPacket({
        topic: currentRoomTopic,
        event: "phx_leave",
        payload: {},
        ref: nextRef(),
      });
    }
    currentRoomTopic = null;
    currentRoomCode = null;
    roomJoined = false;
    roomJoinRef = null;
    roomPresenceState = {};
    roomUserMeta = null;
    notifyRoomPresence();
  }

  function sendRoomBroadcast(eventName, payload) {
    if (!currentRoomTopic || !roomJoined) return false;
    return sendPacket({
      topic: currentRoomTopic,
      event: "broadcast",
      payload: {
        type: "broadcast",
        event: eventName,
        payload,
      },
      ref: nextRef(),
    });
  }

  function getTabId() {
    return tabId;
  }

  function getRoomCode() {
    return currentRoomCode;
  }

  function onLobbyChange(cb) {
    if (typeof cb === "function") lobbyListeners.add(cb);
    return () => lobbyListeners.delete(cb);
  }

  function onChatMessage(cb) {
    if (typeof cb === "function") chatListeners.add(cb);
    return () => chatListeners.delete(cb);
  }

  function onLobbyChatSync(cb) {
    if (typeof cb === "function") lobbyChatSyncListeners.add(cb);
    return () => lobbyChatSyncListeners.delete(cb);
  }

  function onRoomPresence(cb) {
    if (typeof cb === "function") roomListeners.add(cb);
    return () => roomListeners.delete(cb);
  }

  function onRoomEvent(cb) {
    if (typeof cb === "function") roomEventListeners.add(cb);
    return () => roomEventListeners.delete(cb);
  }

  function setAuthAccessToken(token) {
    const nextToken = token || null;
    if (nextToken === authAccessToken && (!nextToken || dbJoined)) return;
    authAccessToken = nextToken;
    if (!ws || ws.readyState !== 1) {
      if (authAccessToken) connect();
      return;
    }
    leaveDbChangesChannel();
    if (authAccessToken) {
      joinDbChangesChannel();
    }
  }

  function onDbChange(cb) {
    if (typeof cb === "function") dbChangeListeners.add(cb);
    return () => dbChangeListeners.delete(cb);
  }

  function onAppConfigChange(cb) {
    if (typeof cb === "function") appConfigListeners.add(cb);
    return () => appConfigListeners.delete(cb);
  }

  function sendModSyncPing(kind, targetUserId = null) {
    if (!ws || ws.readyState !== 1) return false;
    return sendPacket({
      topic: LOBBY_TOPIC,
      event: "broadcast",
      payload: {
        type: "broadcast",
        event: "mod_sync_ping",
        payload: { kind: String(kind || "chat"), targetUserId: targetUserId || null, ts: Date.now() },
      },
      ref: nextRef(),
    });
  }

  function onModSyncPing(cb) {
    if (typeof cb === "function") modPingListeners.add(cb);
    return () => modPingListeners.delete(cb);
  }

  global.FormulaFableRealtime = {
    connect,
    getTabId,
    getRoomCode,
    setLobbyUser,
    setAuthAccessToken,
    sendGlobalChat,
    requestGlobalChatSync,
    sendGlobalChatHistory,
    sendModSyncPing,
    onModSyncPing,
    joinRoom,
    updateRoomPresence,
    leaveRoom,
    sendRoomBroadcast,
    onLobbyChange,
    onChatMessage,
    onLobbyChatSync,
    onRoomPresence,
    onRoomEvent,
    onDbChange,
    onAppConfigChange,
  };
})(window);
