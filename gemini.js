(function (global) {
  function isValidCoord(cellId) {
    return typeof cellId === "string" && /^[A-F](?:[1-9]|10)$/.test(cellId.trim().toUpperCase());
  }

  function normalizeGeneratedScenario(raw) {
    const targetCell = String(raw.targetCell || "").trim().toUpperCase();
    if (!isValidCoord(targetCell)) {
      throw new Error(`Generated targetCell "${raw.targetCell}" is outside A1:F10.`);
    }

    const cells = {};
    if (raw.cells && typeof raw.cells === "object") {
      if (Array.isArray(raw.cells)) {
        for (const item of raw.cells) {
          if (!item || !isValidCoord(item.cellId)) continue;
          const coord = item.cellId.trim().toUpperCase();
          if (coord === targetCell) continue;
          if (item.isNumber && typeof item.numberValue === "number" && Number.isFinite(item.numberValue)) {
            cells[coord] = item.numberValue;
          } else if (item.stringValue !== undefined && item.stringValue !== null) {
            cells[coord] = String(item.stringValue);
          }
        }
      } else {
        for (const [k, v] of Object.entries(raw.cells)) {
          const coord = String(k || "").trim().toUpperCase();
          if (!isValidCoord(coord) || coord === targetCell) continue;
          cells[coord] = v;
        }
      }
    }

    const solution = String(raw.solution || "").trim();
    if (!solution.startsWith("=")) {
      throw new Error("Generated solution does not start with '='.");
    }

    const hints = Array.isArray(raw.hints) ? raw.hints.slice(0, 2).map(String) : [];
    while (hints.length < 2) {
      hints.push("Double-check the function syntax and cell range in your formula.");
    }

    return {
      title: String(raw.title || "Practice Challenge"),
      description: String(raw.description || `Write a formula in ${targetCell}.`),
      targetCell,
      cells,
      solution,
      hints,
      explanation: String(raw.explanation || ""),
      expectedAnswer: raw.expectedAnswer,
    };
  }

  async function generatePracticeScenario(apiKeyIgnored, functionName, themeSeed) {
    const cleanFn = String(functionName || "SUM").trim().toUpperCase();
    const response = await fetch("./api/generate-scenario", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ functionName: cleanFn, themeSeed }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || `Failed to generate scenario (${response.status}).`);
    }

    return normalizeGeneratedScenario(data);
  }

  async function generateDailyChallenge(dateKey, customApiKey) {
    const cleanDate = String(dateKey || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const trimmedKey = String(customApiKey || "").trim();

    if (trimmedKey) {
      const prompt = [
        `Create one fresh Microsoft Excel formula puzzle for ${cleanDate}.`,
        `Grid coordinates must be strictly inside A1:F10. Row 1 should hold table headers.`,
        `Pick an empty targetCell and provide an Excel formula starting with '='.`,
        `Return ONLY valid JSON with keys: "title", "description", "targetCell", "cells", "solution", "hints" (2 items), "explanation".`,
        `Use standard Excel functions supported by HyperFormula (SUM, AVERAGE, IF, COUNTIF, SUMIF, VLOOKUP, FIND, SUBSTITUTE, YEAR, NETWORKDAYS, LARGE, CHOOSE, SWITCH).`,
      ].join(" ");

      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(trimmedKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.7 },
          }),
        }
      );

      if (!geminiRes.ok) {
        const errData = await geminiRes.json().catch(() => ({}));
        throw new Error(errData?.error?.message || `Gemini API error (${geminiRes.status})`);
      }

      const payload = await geminiRes.json();
      const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
      const normalized = normalizeGeneratedScenario(JSON.parse(rawText));
      normalized.dateKey = cleanDate;
      normalized.source = "gemini";
      return normalized;
    }

    const response = await fetch("./api/daily-challenge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dateKey: cleanDate }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || `Failed to load daily challenge (${response.status}).`);
    }

    const normalized = normalizeGeneratedScenario(data);
    normalized.dateKey = cleanDate;
    normalized.source = data.source || "server";
    return normalized;
  }

  async function explainFormulaMistake(apiKeyIgnored, context) {
    const response = await fetch("./api/explain-mistake", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(context),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || `Failed to explain mistake (${response.status}).`);
    }

    return data.explanation || "";
  }

  global.FormulaQuestGemini = {
    generatePracticeScenario,
    generateDailyChallenge,
    explainFormulaMistake,
  };
})(window);
