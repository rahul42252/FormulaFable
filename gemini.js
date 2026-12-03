(function (global) {
  const GEMINI_MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite"];
  const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

  const SCENARIO_SCHEMA = {
    type: "OBJECT",
    properties: {
      title: {
        type: "STRING",
        description: "Short business-style title for the spreadsheet scenario.",
      },
      description: {
        type: "STRING",
        description:
          "Clear 1-2 sentence task telling the player which targetCell to fill and what to calculate.",
      },
      targetCell: {
        type: "STRING",
        description:
          "Single empty cell coordinate strictly inside columns A-F and rows 1-10 (e.g. B6, C7, D2). Never use column G or row 11+.",
      },
      cells: {
        type: "ARRAY",
        description: "Populated grid cells within A1:F10 (excluding targetCell).",
        items: {
          type: "OBJECT",
          properties: {
            cellId: { type: "STRING" },
            isNumber: { type: "BOOLEAN" },
            numberValue: { type: "NUMBER" },
            stringValue: { type: "STRING" },
          },
          required: ["cellId", "isNumber"],
        },
      },
      solution: {
        type: "STRING",
        description: "Valid Excel formula starting with '=' for targetCell.",
      },
      hints: {
        type: "ARRAY",
        description: "Exactly 2 progressive hints: first a gentle nudge, second nearly the answer.",
        items: { type: "STRING" },
      },
      explanation: {
        type: "STRING",
        description: "Short 1-2 sentence explanation of how the Excel function works.",
      },
    },
    required: ["title", "description", "targetCell", "cells", "solution", "hints", "explanation"],
  };

  async function callGemini(apiKey, body) {
    const trimmedKey = (apiKey || "").trim();
    if (!trimmedKey) {
      throw new Error("Please enter your Gemini API key first.");
    }

    let lastError = null;
    for (let i = 0; i < GEMINI_MODELS.length; i += 1) {
      const model = GEMINI_MODELS[i];
      const endpoint = `${GEMINI_BASE}/${model}:generateContent?key=${encodeURIComponent(trimmedKey)}`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const apiMsg = data && data.error && data.error.message;
        lastError = new Error(apiMsg || `Gemini API request failed (${response.status}).`);
        const isTransient = response.status === 503 || response.status === 429;
        if (isTransient && i < GEMINI_MODELS.length - 1) {
          continue;
        }
        throw lastError;
      }

      const text =
        data &&
        data.candidates &&
        data.candidates[0] &&
        data.candidates[0].content &&
        data.candidates[0].content.parts &&
        data.candidates[0].content.parts[0] &&
        data.candidates[0].content.parts[0].text;

      if (!text) {
        lastError = new Error("Gemini returned an empty response.");
        continue;
      }

      return text;
    }

    throw lastError || new Error("Gemini API request failed.");
  }

  function isValidCoord(cellId) {
    return typeof cellId === "string" && /^[A-F](?:[1-9]|10)$/.test(cellId.trim().toUpperCase());
  }

  function normalizeGeneratedScenario(raw) {
    const targetCell = String(raw.targetCell || "").trim().toUpperCase();
    if (!isValidCoord(targetCell)) {
      throw new Error(`Generated targetCell "${raw.targetCell}" is outside A1:F10.`);
    }

    const cells = {};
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
    };
  }

  async function generatePracticeScenario(apiKey, functionName, themeSeed) {
    const cleanFn = String(functionName || "SUM").trim().toUpperCase();
    const prompt = [
      `Create a brand-new, realistic Excel practice puzzle focused on the ${cleanFn} function.`,
      `Randomness seed: ${themeSeed}. Pick a realistic business context (e.g., retail stores, student grades, customer orders, warehouse inventory, HR payroll, or SaaS metrics) that differs from standard textbook examples.`,
      `Grid bounds: ONLY columns A, B, C, D, E, F and rows 1 through 10 (coordinates A1:F10). targetCell MUST be inside A1:F10 (never G1 or row 11+) and left empty in cells[].`,
      `Formula compatibility rules (MUST follow):`,
      `- solution MUST start with '=' and use ${cleanFn}.`,
      `- Use standard Excel functions supported by HyperFormula (avoid XLOOKUP, CONCAT, TEXTJOIN, FILTER, UNIQUE; use VLOOKUP with 0/FALSE, INDEX/MATCH, CONCATENATE or & instead).`,
      `- Put numeric data as isNumber: true with numberValue, and text headers/labels as isNumber: false with stringValue.`,
      `- Ensure description clearly states the exact targetCell and business goal.`,
      `- Provide 2 hints: hint 1 is a gentle nudge, hint 2 is nearly the exact formula.`,
    ].join("\n");

    const rawText = await callGemini(apiKey, {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.9,
        responseMimeType: "application/json",
        responseSchema: SCENARIO_SCHEMA,
      },
    });

    const parsed = JSON.parse(rawText);
    return normalizeGeneratedScenario(parsed);
  }

  async function explainFormulaMistake(apiKey, context) {
    const gridLines = Object.entries(context.cells || {})
      .map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
      .join(", ");

    const prompt = [
      `You are a friendly, patient Excel tutor helping a beginner in "Formula Quest".`,
      `Task (${context.title}): ${context.description}`,
      `Target cell: ${context.targetCell}`,
      `Spreadsheet data: { ${gridLines} }`,
      `Expected result in ${context.targetCell}: ${JSON.stringify(context.expectedAnswer)}`,
      `Player's submitted formula: ${context.submittedFormula}`,
      `What their formula evaluated to: ${context.actualOutput}`,
      context.reasonNote ? `Validation note: ${context.reasonNote}` : "",
      `Explain in 2 to 3 short, simple sentences why their formula was wrong and give a helpful pointer on how to fix it. Do not simply paste the complete exact answer unless they only made a tiny typo; focus on the concept.`,
    ]
      .filter(Boolean)
      .join("\n");

    const text = await callGemini(apiKey, {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 320,
      },
    });

    return text.trim();
  }

  global.FormulaQuestGemini = {
    generatePracticeScenario,
    explainFormulaMistake,
  };
})(window);
