window.FORMULA_QUEST_WORLDS = [
  {
    worldNumber: 1,
    title: "Fundamentals",
    subtitle: "Master core math, aggregation, and cell references.",
    topics: ["SUM", "AVERAGE", "MIN & MAX", "COUNT", "References", "Fix #REF!"],
    levels: [
      {
        levelNumber: 1,
        title: "Total Store Sales",
        description:
          "Calculate total weekly sales across all four retail stores (B2:B5) in cell B6.",
        targetCell: "B6",
        expectedAnswer: 1500,
        hints: [
          "Use an Excel aggregation function that adds up a range of numbers.",
          "Use =SUM(...) covering the store sales in cells B2 through B5.",
        ],
        solution: "=SUM(B2:B5)",
        explanation:
          "SUM(range) adds all numbers in a range of cells. For example, =SUM(B2:B5) adds cells B2 through B5 in one step.",
        cells: {
          A1: "Store", B1: "Sales",
          A2: "Northside", B2: 420,
          A3: "Downtown", B3: 310,
          A4: "Harbor", B4: 540,
          A5: "Midtown", B5: 230,
          A6: "Total",
        },
      },
      {
        levelNumber: 2,
        title: "Average Student Score",
        description:
          "Find the class average across the five student exam scores in B2:B6 and place it in cell B7.",
        targetCell: "B7",
        expectedAnswer: 87,
        hints: [
          "Excel has a built-in function that computes the arithmetic mean of a range.",
          "Use =AVERAGE(...) across the five score cells B2 through B6.",
        ],
        solution: "=AVERAGE(B2:B6)",
        explanation:
          "AVERAGE(range) computes the arithmetic mean of all numeric cells in a range. =AVERAGE(B2:B6) totals the 5 scores and divides by 5.",
        cells: {
          A1: "Student", B1: "Score",
          A2: "Maya", B2: 88,
          A3: "Liam", B3: 92,
          A4: "Noah", B4: 76,
          A5: "Aria", B5: 84,
          A6: "Zoe", B6: 95,
          A7: "Average",
        },
      },
      {
        levelNumber: 3,
        title: "Temperature Spread (MIN & MAX)",
        description:
          "Find the store cooler temperature spread (highest minus lowest temperature) for B2:B6 in cell B7.",
        targetCell: "B7",
        expectedAnswer: 21,
        hints: [
          "Subtract the smallest value in the temperature range from the largest value.",
          "Combine MAX(B2:B6) and MIN(B2:B6) in one formula: =MAX(...)-MIN(...).",
        ],
        solution: "=MAX(B2:B6)-MIN(B2:B6)",
        explanation:
          "MAX(range) returns the largest number and MIN(range) returns the smallest. Subtracting them (=MAX(B2:B6)-MIN(B2:B6)) gives the full range.",
        cells: {
          A1: "Day", B1: "Temp",
          A2: "Mon", B2: 64,
          A3: "Tue", B3: 79,
          A4: "Wed", B4: 71,
          A5: "Thu", B5: 85,
          A6: "Fri", B6: 68,
          A7: "Spread",
        },
      },
      {
        levelNumber: 4,
        title: "Count Numeric Orders",
        description:
          "Count how many cells in B2:B7 contain numeric order amounts and put the result in cell B8.",
        targetCell: "B8",
        expectedAnswer: 4,
        hints: [
          "Use a counting function that counts only cells containing numbers (skipping text).",
          "Use =COUNT(...) over the order amount range B2 through B7.",
        ],
        solution: "=COUNT(B2:B7)",
        explanation:
          "COUNT(range) counts how many cells contain numbers while ignoring text entries like \"Pending\" or \"Cancelled\" and empty cells.",
        cells: {
          A1: "Order", B1: "Amount",
          A2: "#101", B2: 45,
          A3: "#102", B3: "Pending",
          A4: "#103", B4: 120,
          A5: "#104", B5: 75,
          A6: "#105", B6: "Cancelled",
          A7: "#106", B7: 60,
          A8: "Count",
        },
      },
      {
        levelNumber: 5,
        title: "Multiply Price by Quantity",
        description:
          "Calculate Laptop order revenue in cell D2 by multiplying Price (B2) by Quantity (C2) using cell references.",
        targetCell: "D2",
        expectedAnswer: 3000,
        requiredRefs: ["B2", "C2"],
        hints: [
          "Multiply the Laptop Price cell and Quantity cell using their cell addresses.",
          "Multiply B2 and C2 with the * operator: =B2*C2 (or =PRODUCT(B2,C2)).",
        ],
        solution: "=B2*C2",
        explanation:
          "Referencing cells like =B2*C2 lets Excel multiply stored values dynamically—if Price or Quantity updates, revenue recalculates automatically.",
        cells: {
          A1: "Product", B1: "Price", C1: "Qty", D1: "Revenue",
          A2: "Laptop", B2: 750, C2: 4,
          A3: "Monitor", B3: 300, C3: 6, D3: "=B3*C3",
          A4: "Keyboard", B4: 80, C4: 10, D4: "=B4*C4",
        },
      },
      {
        levelNumber: 6,
        isBonus: true,
        title: "Bonus: Fix the #REF! Error",
        description:
          "Cell B5 has a broken formula (=SUM(B2:B4)+#REF!) from a deleted cell. Repair it to sum store sales B2:B4.",
        targetCell: "B5",
        initialFormula: "=SUM(B2:B4)+#REF!",
        expectedAnswer: 1270,
        hints: [
          "A #REF! error happens when a formula points to a cell or sheet that was deleted.",
          "Remove the broken +#REF! reference so the formula is simply =SUM(B2:B4).",
        ],
        solution: "=SUM(B2:B4)",
        explanation:
          "#REF! means an invalid cell reference. Removing the deleted reference leaves =SUM(B2:B4), cleanly totaling the remaining cells.",
        cells: {
          A1: "Store", B1: "Sales",
          A2: "Northside", B2: 420,
          A3: "Downtown", B3: 310,
          A4: "Harbor", B4: 540,
          A5: "Total",
        },
      },
    ],
  },
  {
    worldNumber: 2,
    title: "Logic & Conditions",
    subtitle: "Evaluate rules and summarize filtered business data.",
    topics: ["IF", "COUNTIF", "SUMIF", "AVERAGEIF", "IF + AND", "Fix #DIV/0!"],
    levels: [
      {
        levelNumber: 1,
        title: "Store Quota Check (IF)",
        description:
          "In cell D2, return \"Met\" if Oakridge store's Sales (B2) are at least its Quota (C2), otherwise return \"Missed\".",
        targetCell: "D2",
        expectedAnswer: "Met",
        requiredRefs: ["B2", "C2"],
        hints: [
          "Use a logical function that returns one text value when a comparison is true and another when false.",
          "Use =IF(B2>=C2, \"Met\", \"Missed\") matching the example in row 3.",
        ],
        solution: '=IF(B2>=C2,"Met","Missed")',
        explanation:
          "IF(condition, value_if_true, value_if_false) tests a condition and returns different outcomes depending on whether it passes or fails.",
        cells: {
          A1: "Store", B1: "Sales", C1: "Quota", D1: "Status",
          A2: "Oakridge", B2: 14200, C2: 12000,
          A3: "Bayview", B3: 9800, C3: 10000, D3: '=IF(B3>=C3,"Met","Missed")',
        },
      },
      {
        levelNumber: 2,
        title: "Count Shipped Orders (COUNTIF)",
        description:
          "Count how many customer orders in C2:C7 have the status \"Shipped\" and enter the formula in cell B8.",
        targetCell: "B8",
        expectedAnswer: 4,
        hints: [
          "Use a conditional counting function that checks a range against one criterion.",
          "Use =COUNTIF(C2:C7, \"Shipped\") to count matching order statuses.",
        ],
        solution: '=COUNTIF(C2:C7,"Shipped")',
        explanation:
          "COUNTIF(range, criteria) counts only the cells in a range that match a specific condition, such as \"Shipped\".",
        cells: {
          A1: "Order", B1: "Region", C1: "Status",
          A2: "#201", B2: "East", C2: "Shipped",
          A3: "#202", B3: "West", C3: "Pending",
          A4: "#203", B4: "East", C4: "Shipped",
          A5: "#204", B5: "North", C5: "Shipped",
          A6: "#205", B6: "South", C6: "Cancelled",
          A7: "#206", B7: "West", C7: "Shipped",
          A8: "Shipped Count",
        },
      },
      {
        levelNumber: 3,
        title: "West Region Revenue (SUMIF)",
        description:
          "Calculate total revenue (C2:C6) for stores located in the \"West\" region (B2:B6) in cell C7.",
        targetCell: "C7",
        expectedAnswer: 28500,
        hints: [
          "Use a conditional sum function with a region range, criteria, and revenue sum range.",
          "Use =SUMIF(B2:B6, \"West\", C2:C6) to add only West store revenues.",
        ],
        solution: '=SUMIF(B2:B6,"West",C2:C6)',
        explanation:
          "SUMIF(criteria_range, criteria, sum_range) totals values in sum_range only for rows where criteria_range matches your condition.",
        cells: {
          A1: "Store", B1: "Region", C1: "Revenue",
          A2: "Pine St", B2: "West", C2: 12500,
          A3: "Oak Ave", B3: "East", C3: 9400,
          A4: "Pier 4", B4: "West", C4: 16000,
          A5: "Hilltop", B5: "North", C5: 11200,
          A6: "Maple Rd", B6: "East", C6: 8700,
          A7: "West Total",
        },
      },
      {
        levelNumber: 4,
        title: "Honors Track Average (AVERAGEIF)",
        description:
          "Compute the average test score (C2:C6) for students in the \"Honors\" track (B2:B6) in cell C7.",
        targetCell: "C7",
        expectedAnswer: 91,
        hints: [
          "Use Excel's conditional average function over the Track and Score columns.",
          "Use =AVERAGEIF(B2:B6, \"Honors\", C2:C6) to average only Honors scores.",
        ],
        solution: '=AVERAGEIF(B2:B6,"Honors",C2:C6)',
        explanation:
          "AVERAGEIF(criteria_range, criteria, average_range) averages numeric cells in average_range for rows matching your criteria.",
        cells: {
          A1: "Student", B1: "Track", C1: "Score",
          A2: "Maya", B2: "Honors", C2: 94,
          A3: "Liam", B3: "Standard", C3: 82,
          A4: "Noah", B4: "Honors", C4: 88,
          A5: "Aria", B5: "Honors", C5: 91,
          A6: "Zoe", B6: "Standard", C6: 85,
          A7: "Honors Avg",
        },
      },
      {
        levelNumber: 5,
        title: "Employee Bonus Eligibility (IF + AND)",
        description:
          "In cell D2, award \"Bonus\" if Elena's SalesScore (B2) is >= 90 AND Attendance (C2) is >= 95; otherwise return \"Standard\".",
        targetCell: "D2",
        expectedAnswer: "Bonus",
        requiredRefs: ["B2", "C2"],
        hints: [
          "Nest AND(...) inside an IF(...) formula to verify both thresholds at once.",
          "Use =IF(AND(B2>=90, C2>=95), \"Bonus\", \"Standard\") like rows 3 and 4.",
        ],
        solution: '=IF(AND(B2>=90,C2>=95),"Bonus","Standard")',
        explanation:
          "Combining AND() inside IF() ensures multiple conditions must all be true before triggering the \"Bonus\" outcome.",
        cells: {
          A1: "Employee", B1: "SalesScore", C1: "Attendance", D1: "Tier",
          A2: "Elena", B2: 94, C2: 97,
          A3: "Marcus", B3: 85, C3: 98, D3: '=IF(AND(B3>=90,C3>=95),"Bonus","Standard")',
          A4: "Priya", B4: 92, C4: 90, D4: '=IF(AND(B4>=90,C4>=95),"Bonus","Standard")',
        },
      },
      {
        levelNumber: 6,
        isBonus: true,
        title: "Bonus: Fix the #DIV/0! Error",
        description:
          "Cell D2 divides Orders (B2) by Visits (C2) and shows #DIV/0! because Visits is 0. Fix D2 using IF or IFERROR to return 0 instead.",
        targetCell: "D2",
        initialFormula: "=B2/C2",
        expectedAnswer: 0,
        requiredRefs: ["B2", "C2"],
        hints: [
          "Check if C2 is 0 with IF(C2=0, 0, B2/C2) or wrap B2/C2 in IFERROR.",
          "Use =IFERROR(B2/C2,0) or =IF(C2=0,0,B2/C2).",
        ],
        solution: "=IFERROR(B2/C2,0)",
        explanation:
          "#DIV/0! occurs when dividing by zero. Using IF(C2=0, 0, B2/C2) or IFERROR(B2/C2, 0) safely returns 0.",
        cells: {
          A1: "Store", B1: "Orders", C1: "Visits", D1: "ConvRate",
          A2: "Bayview", B2: 40, C2: 0,
          A3: "Oakridge", B3: 60, C3: 200, D3: "=IFERROR(B3/C3,0)",
        },
      },
    ],
  },
  {
    worldNumber: 3,
    title: "Lookup & Text Tools",
    subtitle: "Look up records across tables and standardize text data.",
    topics: ["VLOOKUP", "INDEX/MATCH", "CONCATENATE", "LEFT", "UPPER", "Fix #N/A"],
    levels: [
      {
        levelNumber: 1,
        title: "Employee Salary Lookup (VLOOKUP)",
        description:
          "Use VLOOKUP in cell F2 to find the Salary (column 4) for the Employee ID listed in F1 (\"E103\") from table A2:D5.",
        targetCell: "F2",
        expectedAnswer: 84000,
        requiredRefs: ["F1"],
        hints: [
          "Search for F1 in the first column of A2:D5 and return the 4th column with an exact match.",
          "Use =VLOOKUP(F1, A2:D5, 4, FALSE) (or 0 for exact match).",
        ],
        solution: "=VLOOKUP(F1,A2:D5,4,FALSE)",
        explanation:
          "VLOOKUP(key, table, col_index, FALSE) searches the leftmost column of a table for an exact match and returns the value from col_index.",
        cells: {
          A1: "ID", B1: "Employee", C1: "Dept", D1: "Salary", F1: "E103",
          A2: "E101", B2: "Alice Park", C2: "Sales", D2: 72000,
          A3: "E102", B3: "Bob Lin", C3: "Engineering", D3: 96000,
          A4: "E103", B4: "Cara Diaz", C4: "Marketing", D4: 84000,
          A5: "E104", B5: "Dan Wu", C5: "Operations", D5: 78000,
        },
      },
      {
        levelNumber: 2,
        title: "Store Manager Lookup (INDEX & MATCH)",
        description:
          "In cell F2, look up the Manager (C2:C5) for the store named in F1 (\"Harbor\" in A2:A5) using INDEX and MATCH.",
        targetCell: "F2",
        expectedAnswer: "Priya Nair",
        requiredRefs: ["F1"],
        hints: [
          "Use MATCH(F1, A2:A5, 0) to find the row position, then pass it to INDEX(C2:C5, ...).",
          "Use =INDEX(C2:C5, MATCH(F1, A2:A5, 0)).",
        ],
        solution: "=INDEX(C2:C5,MATCH(F1,A2:A5,0))",
        explanation:
          "MATCH finds a value's row position, and INDEX returns the cell at that position in another column—flexible even when lookup columns aren't first.",
        cells: {
          A1: "Store", B1: "City", C1: "Manager", D1: "Sales", F1: "Harbor",
          A2: "North", B2: "Boston", C2: "Sam Lee", D2: 18400,
          A3: "Harbor", B3: "Seattle", C3: "Priya Nair", D3: 21500,
          A4: "Valley", B4: "Austin", C4: "Leo Cruz", D4: 16200,
          A5: "Central", B5: "Denver", C5: "Mia Patel", D5: 19800,
        },
      },
      {
        levelNumber: 3,
        title: "Employee Full Name (CONCATENATE)",
        description:
          "Combine Maya's First (A2) and Last (B2) name with a space between them in cell D2.",
        targetCell: "D2",
        expectedAnswer: "Maya Chen",
        requiredRefs: ["A2", "B2"],
        hints: [
          "Join A2, a space \" \", and B2 using CONCATENATE(...) or the & operator.",
          "Use =CONCATENATE(A2, \" \", B2) or =A2&\" \"&B2.",
        ],
        solution: '=CONCATENATE(A2," ",B2)',
        explanation:
          "CONCATENATE() or the & operator joins separate text cells and literal characters like spaces into a single formatted string.",
        cells: {
          A1: "First", B1: "Last", C1: "Dept", D1: "Full Name",
          A2: "Maya", B2: "Chen", C2: "Finance",
          A3: "Liam", B3: "Brooks", C3: "Sales", D3: '=A3&" "&B3',
          A4: "Noah", B4: "Patel", C4: "Support", D4: '=CONCATENATE(A4," ",B4)',
        },
      },
      {
        levelNumber: 4,
        title: "Extract Order Hub Code (LEFT)",
        description:
          "Extract the 3-letter city hub prefix from the order SKU in cell B2 (\"NYC-4092\") into cell C2.",
        targetCell: "C2",
        expectedAnswer: "NYC",
        requiredRefs: ["B2"],
        hints: [
          "Use a text function that pulls a specific number of characters from the start of a string.",
          "Use =LEFT(B2, 3) to take the first 3 characters of B2.",
        ],
        solution: "=LEFT(B2,3)",
        explanation:
          "LEFT(text, num_chars) extracts the leftmost characters from a text cell—ideal for parsing prefixes from order SKUs or IDs.",
        cells: {
          A1: "Order", B1: "SKU", C1: "Hub",
          A2: "#301", B2: "NYC-4092",
          A3: "#302", B3: "SFO-1184", C3: "=LEFT(B3,3)",
          A4: "#303", B4: "AUS-7720", C4: "=LEFT(B4,3)",
        },
      },
      {
        levelNumber: 5,
        title: "Standardize Store Promo Code (UPPER)",
        description:
          "Convert the store draft promo code in cell B2 (\"summer25\") to all uppercase letters in cell C2.",
        targetCell: "C2",
        expectedAnswer: "SUMMER25",
        requiredRefs: ["B2"],
        hints: [
          "Use a text function that transforms all letters in a cell to uppercase.",
          "Use =UPPER(B2) to standardize the code in C2.",
        ],
        solution: "=UPPER(B2)",
        explanation:
          "UPPER(text) converts all lowercase letters in a string to uppercase, keeping promo codes and IDs consistent across teams.",
        cells: {
          A1: "Store", B1: "Draft Code", C1: "Promo Code",
          A2: "Downtown", B2: "summer25",
          A3: "Harbor", B3: "fallsale", C3: "=UPPER(B3)",
          A4: "Midtown", B4: "vipclub", C4: "=UPPER(B4)",
        },
      },
      {
        levelNumber: 6,
        isBonus: true,
        title: "Bonus: Fix the #N/A Error",
        description:
          "Cell F2 shows #N/A because it searches for non-existent ID \"E999\". Fix F2 to look up the valid ID in F1 (\"E102\").",
        targetCell: "F2",
        initialFormula: '=VLOOKUP("E999",A2:D5,4,FALSE)',
        expectedAnswer: 96000,
        requiredRefs: ["F1"],
        hints: [
          "#N/A means VLOOKUP could not find the lookup value in the first column.",
          "Replace \"E999\" with cell reference F1: =VLOOKUP(F1,A2:D5,4,FALSE).",
        ],
        solution: "=VLOOKUP(F1,A2:D5,4,FALSE)",
        explanation:
          "#N/A indicates a missing lookup value. Pointing VLOOKUP to F1 (\"E102\") matches Bob Lin's row and returns 96000.",
        cells: {
          A1: "ID", B1: "Employee", C1: "Dept", D1: "Salary", F1: "E102",
          A2: "E101", B2: "Alice Park", C2: "Sales", D2: 72000,
          A3: "E102", B3: "Bob Lin", C3: "Engineering", D3: 96000,
          A4: "E103", B4: "Cara Diaz", C4: "Marketing", D4: 84000,
          A5: "E104", B5: "Dan Wu", C5: "Operations", D5: 78000,
        },
      },
    ],
  },
  {
    worldNumber: 4,
    title: "Business Analytics",
    subtitle: "Solve multi-criteria reporting, rounding, and error-safe KPIs.",
    topics: ["SUMIFS", "COUNTIFS", "ROUND", "SUMPRODUCT", "IFERROR", "Fix #DIV/0!"],
    levels: [
      {
        levelNumber: 1,
        title: "Multi-Criteria Order Revenue (SUMIFS)",
        description:
          "Calculate total order Amount (D2:D6) where Channel (B2:B6) is \"Online\" AND Region (C2:C6) is \"East\" in cell D7.",
        targetCell: "D7",
        expectedAnswer: 1850,
        hints: [
          "Use Excel's multi-criteria sum function, starting with the sum range D2:D6.",
          "Use =SUMIFS(D2:D6, B2:B6, \"Online\", C2:C6, \"East\").",
        ],
        solution: '=SUMIFS(D2:D6,B2:B6,"Online",C2:C6,"East")',
        explanation:
          "SUMIFS(sum_range, range1, criteria1, range2, criteria2, ...) adds values only in rows that satisfy every condition simultaneously.",
        cells: {
          A1: "Order", B1: "Channel", C1: "Region", D1: "Amount",
          A2: "#401", B2: "Online", C2: "East", D2: 750,
          A3: "#402", B3: "Store", C3: "East", D3: 420,
          A4: "#403", B4: "Online", C4: "West", D4: 680,
          A5: "#404", B5: "Online", C5: "East", D5: 1100,
          A6: "#405", B6: "Store", C6: "West", D6: 530,
          A7: "Online East",
        },
      },
      {
        levelNumber: 2,
        title: "Count Trained Sales Staff (COUNTIFS)",
        description:
          "Count how many employees are in \"Sales\" (B2:B6) AND have Trained = \"Yes\" (C2:C6) in cell D7.",
        targetCell: "D7",
        expectedAnswer: 2,
        hints: [
          "Use a multi-criteria counting function with pairs of range and criterion.",
          "Use =COUNTIFS(B2:B6, \"Sales\", C2:C6, \"Yes\").",
        ],
        solution: '=COUNTIFS(B2:B6,"Sales",C2:C6,"Yes")',
        explanation:
          "COUNTIFS(range1, criteria1, range2, criteria2, ...) counts rows where every specified condition holds true.",
        cells: {
          A1: "Employee", B1: "Dept", C1: "Trained", D1: "Years",
          A2: "Elena", B2: "Sales", C2: "Yes", D2: 4,
          A3: "Marcus", B3: "Sales", C3: "No", D3: 2,
          A4: "Priya", B4: "Engineering", C4: "Yes", D4: 5,
          A5: "David", B5: "Sales", C5: "Yes", D5: 3,
          A6: "Nina", B6: "Marketing", C6: "Yes", D6: 1,
          A7: "Trained Sales",
        },
      },
      {
        levelNumber: 3,
        title: "Round Invoice Sales Tax (ROUND)",
        description:
          "In cell D2, calculate the Monitor invoice tax (Subtotal B2 * TaxRate C2) rounded to 2 decimal places.",
        targetCell: "D2",
        expectedAnswer: 20.62,
        requiredRefs: ["B2", "C2"],
        hints: [
          "Multiply B2 by C2 inside a rounding function with 2 decimal digits.",
          "Use =ROUND(B2*C2, 2) matching row 3.",
        ],
        solution: "=ROUND(B2*C2,2)",
        explanation:
          "ROUND(number, num_digits) rounds a value cleanly to exact cents or decimal places, avoiding floating-point drift in financial totals.",
        cells: {
          A1: "Item", B1: "Subtotal", C1: "TaxRate", D1: "Tax",
          A2: "Monitor", B2: 249.99, C2: 0.0825,
          A3: "Desk", B3: 400, C3: 0.0825, D3: "=ROUND(B3*C3,2)",
        },
      },
      {
        levelNumber: 4,
        title: "Weighted Final Course Grade (SUMPRODUCT)",
        description:
          "Calculate the student's weighted final grade across Weights (B2:B5) and Scores (C2:C5) in cell C6.",
        targetCell: "C6",
        expectedAnswer: 88.6,
        hints: [
          "Use a function that multiplies corresponding items in two ranges and sums the products.",
          "Use =SUMPRODUCT(B2:B5, C2:C5) in cell C6.",
        ],
        solution: "=SUMPRODUCT(B2:B5,C2:C5)",
        explanation:
          "SUMPRODUCT(array1, array2) multiplies paired cells row by row and totals them—perfect for weighted grades and total order values.",
        cells: {
          A1: "Component", B1: "Weight", C1: "Score",
          A2: "Homework", B2: 0.2, C2: 90,
          A3: "Midterm", B3: 0.3, C3: 85,
          A4: "Project", B4: 0.2, C4: 95,
          A5: "Final Exam", B5: 0.3, C5: 87,
          A6: "Final Grade",
        },
      },
      {
        levelNumber: 5,
        title: "Error-Safe Revenue Per Visitor (IFERROR)",
        description:
          "In cell D2, calculate Revenue per Visitor (B2 / C2) for the Pop-Up store, safely returning 0 if division by zero causes an error.",
        targetCell: "D2",
        expectedAnswer: 0,
        requiredRefs: ["B2", "C2"],
        hints: [
          "Wrap B2/C2 inside a function that catches spreadsheet errors and substitutes a fallback value.",
          "Use =IFERROR(B2/C2, 0) matching row 3.",
        ],
        solution: "=IFERROR(B2/C2,0)",
        explanation:
          "IFERROR(expression, fallback) evaluates your formula and returns the fallback (like 0) whenever an error such as #DIV/0! occurs.",
        cells: {
          A1: "Store", B1: "Revenue", C1: "Visitors", D1: "Rev/Visitor",
          A2: "Pop-Up", B2: 500, C2: 0,
          A3: "Flagship", B3: 4800, C3: 120, D3: "=IFERROR(B3/C3,0)",
        },
      },
      {
        levelNumber: 6,
        isBonus: true,
        title: "Bonus: Fix the #DIV/0! Error",
        description:
          "Cell D2 calculates Unit Cost (=B2/C2) and shows #DIV/0! because Units (C2) is 0. Repair D2 so it returns 0 when C2 is zero.",
        targetCell: "D2",
        initialFormula: "=B2/C2",
        expectedAnswer: 0,
        requiredRefs: ["B2", "C2"],
        hints: [
          "Wrap the division in IFERROR(..., 0) or guard with IF(C2=0, 0, B2/C2).",
          "Use =IFERROR(B2/C2,0).",
        ],
        solution: "=IFERROR(B2/C2,0)",
        explanation:
          "Wrapping =B2/C2 inside IFERROR(..., 0) prevents #DIV/0! from breaking downstream totals when quantity is zero.",
        cells: {
          A1: "Order", B1: "TotalCost", C1: "Units", D1: "UnitCost",
          A2: "#410", B2: 300, C2: 0,
          A3: "#411", B3: 450, C3: 15, D3: "=IFERROR(B3/C3,0)",
        },
      },
    ],
  },
  {
    worldNumber: 5,
    title: "Data Cleaning",
    subtitle: "Clean messy imports, split text, replace characters, and fix text numbers.",
    topics: ["Remove Duplicates", "Text to Columns", "FIND/SEARCH", "SUBSTITUTE", "VALUE/TEXT", "Fix #N/A"],
    levels: [
      {
        levelNumber: 1,
        interaction: "choice",
        title: "Remove Duplicate Customers",
        description:
          "Rows 3 and 5 share the duplicate email \"maya@acme.com\". Choose the right Excel Data tool action to keep only unique customer records.",
        targetCell: "C3",
        hints: [
          "Look under Excel's Data tab for a built-in deduplication tool.",
          "Select Data → Remove Duplicates and check the Email column.",
        ],
        explanation:
          "Data → Remove Duplicates scans selected columns (such as Email) and deletes repeated rows while keeping the first occurrence.",
        cells: {
          A1: "CustID", B1: "Name", C1: "Email", D1: "City",
          A2: "C101", B2: "Liam Brooks", C2: "liam@acme.com", D2: "Boston",
          A3: "C102", B3: "Maya Chen", C3: "maya@acme.com", D3: "Austin",
          A4: "C103", B4: "Noah Patel", C4: "noah@acme.com", D4: "Seattle",
          A5: "C102", B5: "Maya Chen", C5: "maya@acme.com", D5: "Austin",
        },
        choiceConfig: {
          prompt: "Click the right Excel action to delete duplicate customer rows:",
          options: [
            {
              id: "remove-dups-email",
              icon: "🧹",
              label: "Data → Remove Duplicates (check Email)",
              detail: "Keeps first occurrence of maya@acme.com and deletes row 5",
            },
            {
              id: "sort-az",
              icon: "↕️",
              label: "Data → Sort A to Z",
              detail: "Reorders rows alphabetically without deleting duplicates",
            },
            {
              id: "find-replace",
              icon: "🔍",
              label: "Home → Find & Replace",
              detail: "Swaps matching text but leaves duplicate rows intact",
            },
            {
              id: "freeze-panes",
              icon: "❄️",
              label: "View → Freeze Top Row",
              detail: "Locks header row while scrolling",
            },
          ],
          correctId: "remove-dups-email",
          solutionLabel: "Data → Remove Duplicates (check Email)",
        },
      },
      {
        levelNumber: 2,
        interaction: "choice",
        title: "Text to Columns (Split Data)",
        description:
          "Imported order data in A2:A5 has \"Store,Sales\" combined in a single column. Pick the right Text to Columns configuration to split them into separate columns.",
        targetCell: "A2",
        hints: [
          "Look at the character separating Store name and Sales amount in A2:A5.",
          "Choose Delimited with Comma (,) as the delimiter.",
        ],
        explanation:
          "Data → Text to Columns → Delimited → Comma splits comma-separated text like \"North,420\" cleanly into two columns.",
        cells: {
          A1: "Imported CSV",
          A2: "North,420",
          A3: "Harbor,540",
          A4: "Midtown,230",
          A5: "Downtown,310",
        },
        choiceConfig: {
          prompt: "Select the Text to Columns settings that split A2:A5 cleanly:",
          options: [
            {
              id: "delim-comma",
              icon: "✂️",
              label: "Delimited → Comma (,)",
              detail: "Splits \"North,420\" into [North] and [420]",
            },
            {
              id: "delim-space",
              icon: "␣",
              label: "Delimited → Space",
              detail: "Only splits on spaces; leaves \"North,420\" untouched",
            },
            {
              id: "fixed-width-5",
              icon: "📏",
              label: "Fixed Width → Split at 5 chars",
              detail: "Cuts \"Harbor\" mid-word into [Harbo] and [r,540]",
            },
            {
              id: "merge-cells",
              icon: "🔗",
              label: "Home → Merge & Center",
              detail: "Combines cells instead of splitting them",
            },
          ],
          correctId: "delim-comma",
          solutionLabel: "Delimited → Comma (,)",
        },
      },
      {
        levelNumber: 3,
        title: "Locate Delimiter Position (FIND / SEARCH)",
        description:
          "Find the character position of the hyphen (\"-\") in employee code A2 (\"EMP-409\") and put the number in cell B2.",
        targetCell: "B2",
        expectedAnswer: 4,
        requiredRefs: ["A2"],
        hints: [
          "Use FIND(\"-\", A2) or SEARCH(\"-\", A2) to locate the hyphen's position.",
          "Use =FIND(\"-\",A2).",
        ],
        solution: '=FIND("-",A2)',
        explanation:
          "FIND(substring, text) returns the 1-based position of a character (case-sensitive), while SEARCH() does the same case-insensitively.",
        cells: {
          A1: "EmpCode", B1: "DashPos",
          A2: "EMP-409",
          A3: "ENG-112", B3: '=FIND("-",A3)',
          A4: "SLS-880", B4: '=SEARCH("-",A4)',
        },
      },
      {
        levelNumber: 4,
        title: "Clean Separators (SUBSTITUTE / REPLACE)",
        description:
          "In cell B2, replace all underscores (\"_\") with hyphens (\"-\") in campaign tag A2 (\"2026_Q1_East\").",
        targetCell: "B2",
        expectedAnswer: "2026-Q1-East",
        requiredRefs: ["A2"],
        hints: [
          "Use SUBSTITUTE(text, old_text, new_text) to swap every underscore at once.",
          "Use =SUBSTITUTE(A2,\"_\",\"-\").",
        ],
        solution: '=SUBSTITUTE(A2,"_","-")',
        explanation:
          "SUBSTITUTE(text, old, new) replaces every matching substring—ideal when characters like underscores appear multiple times.",
        cells: {
          A1: "RawTag", B1: "CleanTag",
          A2: "2026_Q1_East",
          A3: "2026_Q2_West", B3: '=SUBSTITUTE(A3,"_","-")',
          A4: "2026_Q3_North", B4: '=SUBSTITUTE(A4,"_","-")',
        },
      },
      {
        levelNumber: 5,
        title: "Fix Text Numbers (VALUE & TEXT)",
        description:
          "Cell A2 holds the price \"149.50\" stored as text. Convert it into a real numeric value in cell B2 using VALUE.",
        targetCell: "B2",
        expectedAnswer: 149.5,
        requiredRefs: ["A2"],
        hints: [
          "Use VALUE(text) to parse a numeric string into a calculable number.",
          "Use =VALUE(A2) in cell B2.",
        ],
        solution: "=VALUE(A2)",
        explanation:
          "VALUE(text) converts numbers stored as text into real numbers so SUM and math formulas include them; TEXT(num, format) does the reverse for display.",
        cells: {
          A1: "TextPrice", B1: "NumericPrice",
          A2: "149.50",
          A3: "85.00", B3: "=VALUE(A3)",
          A4: 125.5, B4: '=TEXT(A4,"$0.00")',
        },
      },
      {
        levelNumber: 6,
        isBonus: true,
        title: "Bonus: Fix the #N/A Error",
        description:
          "Cell F2 shows #N/A because VLOOKUP searches for missing ID \"E109\". Repair F2 to look up the valid ID in F1 (\"E102\").",
        targetCell: "F2",
        initialFormula: '=VLOOKUP("E109",A2:C4,3,FALSE)',
        expectedAnswer: "Engineering",
        requiredRefs: ["F1"],
        hints: [
          "#N/A occurs because \"E109\" does not exist in column A.",
          "Change \"E109\" to F1: =VLOOKUP(F1,A2:C4,3,FALSE).",
        ],
        solution: "=VLOOKUP(F1,A2:C4,3,FALSE)",
        explanation:
          "Replacing a missing hardcoded key with F1 resolves #N/A and returns Bob Lin's department (\"Engineering\").",
        cells: {
          A1: "ID", B1: "Employee", C1: "Dept", F1: "E102",
          A2: "E101", B2: "Alice Park", C2: "Sales",
          A3: "E102", B3: "Bob Lin", C3: "Engineering",
          A4: "E103", B4: "Cara Diaz", C4: "Marketing",
        },
      },
    ],
  },
  {
    worldNumber: 6,
    title: "Dates & Time",
    subtitle: "Extract date parts, count business days, and compute shift hours.",
    topics: ["YEAR/MONTH/DAY", "NETWORKDAYS", "EOMONTH", "WEEKDAY", "Hours Worked", "Fix #DIV/0!"],
    levels: [
      {
        levelNumber: 1,
        title: "Extract Month Number (YEAR, MONTH, DAY)",
        description:
          "Extract the month number (1–12) from the project kickoff date in cell B2 (\"2026-08-14\") into cell C2.",
        targetCell: "C2",
        expectedAnswer: 8,
        requiredRefs: ["B2"],
        hints: [
          "Use MONTH(date) to pull the month number from a date cell.",
          "Use =MONTH(B2) in cell C2.",
        ],
        solution: "=MONTH(B2)",
        explanation:
          "YEAR(date), MONTH(date), and DAY(date) extract each numeric part of a date cleanly for monthly or annual grouping.",
        cells: {
          A1: "Project", B1: "Kickoff", C1: "Month",
          A2: "Alpha", B2: "2026-08-14",
          A3: "Beta", B3: "2026-03-05", C3: "=YEAR(B3)",
          A4: "Gamma", B4: "2026-11-22", C4: "=DAY(B4)",
        },
      },
      {
        levelNumber: 2,
        title: "Working Days Between Dates (NETWORKDAYS)",
        description:
          "Calculate the number of working weekdays between Start (B2: 2026-03-02) and End (C2: 2026-03-13) in cell D2.",
        targetCell: "D2",
        expectedAnswer: 10,
        requiredRefs: ["B2", "C2"],
        hints: [
          "Use NETWORKDAYS(start_date, end_date) to skip Saturdays and Sundays automatically.",
          "Use =NETWORKDAYS(B2,C2).",
        ],
        solution: "=NETWORKDAYS(B2,C2)",
        explanation:
          "NETWORKDAYS(start, end) counts Monday–Friday business days inclusively between two dates, automatically excluding weekends.",
        cells: {
          A1: "Sprint", B1: "Start", C1: "End", D1: "WorkDays",
          A2: "Sprint 1", B2: "2026-03-02", C2: "2026-03-13",
          A3: "Sprint 2", B3: "2026-03-16", C3: "2026-03-20", D3: "=NETWORKDAYS(B3,C3)",
        },
      },
      {
        levelNumber: 3,
        title: "End of Month Due Date (EDATE / EOMONTH)",
        description:
          "In cell C2, find the end-of-month date for invoice date B2 (\"2026-02-10\") using EOMONTH (or formatted with TEXT).",
        targetCell: "C2",
        expectedAnswer: "2026-02-28",
        alternateAnswers: [46081],
        isDateCellTarget: true,
        requiredRefs: ["B2"],
        hints: [
          "Use EOMONTH(B2, 0) to jump to the last calendar day of the same month.",
          "Use =EOMONTH(B2,0) or =TEXT(EOMONTH(B2,0),\"yyyy-mm-dd\").",
        ],
        solution: '=TEXT(EOMONTH(B2,0),"yyyy-mm-dd")',
        explanation:
          "EOMONTH(date, months) returns the last day of the month (handling leap years automatically), while EDATE(date, months) jumps by exact months.",
        cells: {
          A1: "Client", B1: "InvoiceDate", C1: "MonthEnd",
          A2: "Acme Corp", B2: "2026-02-10",
          A3: "Globex", B3: "2026-01-15", C3: '=TEXT(EOMONTH(B3,0),"yyyy-mm-dd")',
        },
      },
      {
        levelNumber: 4,
        title: "Day of Week Code (WEEKDAY)",
        description:
          "In cell C2, return the day-of-week number (1 = Sunday through 7 = Saturday) for delivery date B2 (\"2026-03-18\").",
        targetCell: "C2",
        expectedAnswer: 4,
        requiredRefs: ["B2"],
        hints: [
          "Use WEEKDAY(date) to convert a date into its numeric day of the week.",
          "Use =WEEKDAY(B2) (2026-03-18 is a Wednesday, so 4).",
        ],
        solution: "=WEEKDAY(B2)",
        explanation:
          "WEEKDAY(date) returns 1 (Sun) through 7 (Sat) by default—handy for flagging weekend deliveries or scheduling shifts.",
        cells: {
          A1: "Route", B1: "Delivery", C1: "WeekdayNum",
          A2: "North", B2: "2026-03-18",
          A3: "South", B3: "2026-03-15", C3: "=WEEKDAY(B3)",
        },
      },
      {
        levelNumber: 5,
        title: "Calculate Hours Worked",
        description:
          "Calculate Maya's total hours worked in cell D2 from Shift Start (B2: 09:00) and End (C2: 17:30).",
        targetCell: "D2",
        expectedAnswer: 8.5,
        requiredRefs: ["B2", "C2"],
        hints: [
          "Subtracting times in Excel gives a fraction of a 24-hour day—multiply by 24 to get hours.",
          "Use =(C2-B2)*24 in cell D2.",
        ],
        solution: "=(C2-B2)*24",
        explanation:
          "Excel stores times as fractions of a day (12 hours = 0.5). Multiplying (End - Start) by 24 converts the elapsed time into decimal hours.",
        cells: {
          A1: "Employee", B1: "Start", C1: "End", D1: "Hours",
          A2: "Maya", B2: "09:00", C2: "17:30",
          A3: "Liam", B3: "08:30", C3: "16:30", D3: "=(C3-B3)*24",
        },
      },
      {
        levelNumber: 6,
        isBonus: true,
        title: "Bonus: Fix the #DIV/0! Error",
        description:
          "Cell D2 computes Tasks per Hour (=B2/C2) and shows #DIV/0! because Hours (C2) is 0. Fix D2 to safely return 0 when C2 is zero.",
        targetCell: "D2",
        initialFormula: "=B2/C2",
        expectedAnswer: 0,
        requiredRefs: ["B2", "C2"],
        hints: [
          "Protect the division using IFERROR(..., 0) or IF(C2=0, 0, B2/C2).",
          "Use =IFERROR(B2/C2,0).",
        ],
        solution: "=IFERROR(B2/C2,0)",
        explanation:
          "Whenever an employee has 0 logged hours, IFERROR(B2/C2, 0) prevents #DIV/0! from ruining team averages.",
        cells: {
          A1: "Team", B1: "Tasks", C1: "Hours", D1: "Tasks/Hr",
          A2: "Ops", B2: 120, C2: 0,
          A3: "Support", B3: 90, C3: 7.5, D3: "=IFERROR(B3/C3,0)",
        },
      },
    ],
  },
  {
    worldNumber: 7,
    title: "Analysis Tools",
    subtitle: "Sort, filter, format, pivot, visualize, and validate spreadsheets.",
    topics: ["Sort & Filter", "Cond. Formatting", "Pivot Tables", "Charts", "Data Validation", "Fix #REF!"],
    levels: [
      {
        levelNumber: 1,
        interaction: "choice",
        title: "Sort & Filter Leaderboard",
        description:
          "Management wants to rank stores from highest Revenue to lowest AND view only \"West\" region stores. Click the right Excel Data action.",
        targetCell: "C2",
        hints: [
          "Filter narrows rows by region; Sort Largest to Smallest ranks Revenue from top down.",
          "Apply Filter (Region = \"West\") and Sort Revenue Largest to Smallest (Z → A).",
        ],
        explanation:
          "Combining AutoFilter on Region with Sort Largest to Smallest on Revenue surfaces top regional performers in seconds without altering raw data.",
        cells: {
          A1: "Store", B1: "Region", C1: "Revenue",
          A2: "Pine St", B2: "West", C2: 12500,
          A3: "Oak Ave", B3: "East", C3: 9400,
          A4: "Pier 4", B4: "West", C4: 16000,
          A5: "Hilltop", B5: "North", C5: 11200,
        },
        choiceConfig: {
          prompt: "Click the right Data Ribbon combination:",
          options: [
            {
              id: "filter-west-sort-desc",
              icon: "🔽",
              label: "Filter Region = \"West\" + Sort Revenue Z → A (Largest to Smallest)",
              detail: "Shows Pier 4 ($16,000) then Pine St ($12,500)",
            },
            {
              id: "sort-asc-only",
              icon: "🔼",
              label: "Sort Store A → Z only",
              detail: "Keeps East and North stores visible and orders alphabetically",
            },
            {
              id: "filter-east",
              icon: "🧪",
              label: "Filter Region = \"East\" + Sort Revenue A → Z",
              detail: "Shows East stores from lowest to highest",
            },
            {
              id: "group-rows",
              icon: "📂",
              label: "Data → Subtotal Only",
              detail: "Adds subtotal lines without filtering to West",
            },
          ],
          correctId: "filter-west-sort-desc",
          solutionLabel: "Filter Region = \"West\" + Sort Revenue Z → A (Largest to Smallest)",
        },
      },
      {
        levelNumber: 2,
        interaction: "rule",
        title: "Conditional Formatting Rule",
        description:
          "Highlight high-performing stores in green whenever Sales (B2:B6) is Greater Than 10000.",
        targetCell: "B2",
        hints: [
          "Set Condition to \"Greater Than\", Value to 10000, and Fill Color to Green.",
          "Configure: Greater Than | 10000 | Green Fill.",
        ],
        explanation:
          "Conditional Formatting dynamically colors cells matching your rule—so if a store's sales later cross 10,000, the green highlight updates automatically.",
        cells: {
          A1: "Store", B1: "Sales",
          A2: "Northside", B2: 12400,
          A3: "Downtown", B3: 8900,
          A4: "Harbor", B4: 15200,
          A5: "Midtown", B5: 9800,
          A6: "Westgate", B6: 11600,
        },
        ruleConfig: {
          mode: "conditional-formatting",
          watchRange: { col: 1, startRow: 1, endRow: 5 },
          expectedOperator: "gt",
          expectedValue: 10000,
          expectedColor: "green",
          solutionLabel: "Greater Than 10000 → Green Fill",
        },
      },
      {
        levelNumber: 3,
        interaction: "drag",
        title: "Build a Basic Pivot Table",
        description:
          "Assign the spreadsheet fields into the Pivot Table areas to summarize Total Revenue by Region.",
        targetCell: "C2",
        hints: [
          "Categories you want as row labels go in Rows; numbers to sum go in Values.",
          "Place Region in Rows and Revenue in Values.",
        ],
        explanation:
          "In a Pivot Table, Rows group your records by category (Region) while Values aggregate the numbers (Sum of Revenue).",
        cells: {
          A1: "Order", B1: "Region", C1: "Category", D1: "Revenue",
          A2: "#101", B2: "East", C2: "Hardware", D2: 1200,
          A3: "#102", B3: "West", C3: "Software", D3: 2400,
          A4: "#103", B4: "East", C4: "Software", D4: 1800,
          A5: "#104", B5: "West", C5: "Hardware", D5: 900,
        },
        dragConfig: {
          fields: ["Region", "Category", "Revenue", "Order"],
          zones: [
            { id: "rows", label: "Rows" },
            { id: "columns", label: "Columns (Optional)" },
            { id: "values", label: "Values (Sum)" },
          ],
          expected: {
            rows: ["Region"],
            values: ["Revenue"],
          },
          solutionLabel: "Rows: Region | Values: Revenue",
        },
      },
      {
        levelNumber: 4,
        interaction: "choice",
        title: "Picking the Right Chart Type",
        description:
          "Look at the 6-month website traffic trend (Jan–Jun) on the left. Which Excel chart best visualizes continuous change over time?",
        targetCell: "B2",
        hints: [
          "Time-series data across sequential months works best with a connected trend visual.",
          "Pick Line Chart to highlight growth and dips across Jan–Jun.",
        ],
        explanation:
          "Line charts excel at showing trends over equal time intervals (months, quarters), while pie charts are best for parts of a single whole.",
        cells: {
          A1: "Month", B1: "Visitors",
          A2: "Jan", B2: 1200,
          A3: "Feb", B3: 1450,
          A4: "Mar", B4: 1890,
          A5: "Apr", B5: 2100,
          A6: "May", B6: 2650,
          A7: "Jun", B7: 3120,
        },
        choiceConfig: {
          prompt: "Choose the best Excel chart type for monthly trend data:",
          options: [
            {
              id: "line",
              icon: "📈",
              label: "Line Chart",
              detail: "Connects monthly points to clearly show growth trend over time",
            },
            {
              id: "pie",
              icon: "🥧",
              label: "Pie Chart",
              detail: "Shows share of a whole at one snapshot, not time trends",
            },
            {
              id: "radar",
              icon: "🕸️",
              label: "Radar Chart",
              detail: "Compares multivariate metrics around a center axis",
            },
            {
              id: "treemap",
              icon: "🟩",
              label: "Treemap",
              detail: "Displays nested hierarchical categories",
            },
          ],
          correctId: "line",
          solutionLabel: "Line Chart",
        },
      },
      {
        levelNumber: 5,
        interaction: "rule",
        title: "Data Validation Dropdown List",
        description:
          "Prevent typos in the Status column (C2:C5) by configuring a Data Validation dropdown allowing only: Pending,Shipped,Cancelled",
        targetCell: "C2",
        hints: [
          "Set Allow to \"List\" and enter the comma-separated items in Source.",
          "Configure: Allow = List | Source = Pending,Shipped,Cancelled.",
        ],
        explanation:
          "Data Validation with Allow: List creates an in-cell dropdown menu so teammates can only select approved status values.",
        cells: {
          A1: "Order", B1: "Amount", C1: "Status",
          A2: "#701", B2: 180,
          A3: "#702", B3: 240, C3: "Shipped",
          A4: "#703", B4: 95, C4: "Pending",
          A5: "#704", B5: 310, C5: "Cancelled",
        },
        ruleConfig: {
          mode: "data-validation",
          expectedAllow: "list",
          expectedItems: ["Pending", "Shipped", "Cancelled"],
          solutionLabel: "Allow: List | Source: Pending,Shipped,Cancelled",
        },
      },
      {
        levelNumber: 6,
        isBonus: true,
        title: "Bonus: Fix the #REF! Error",
        description:
          "Cell B5 shows #REF! because its formula (=SUM(B2:B4)+#REF!) references a deleted column. Repair B5 to sum B2:B4.",
        targetCell: "B5",
        initialFormula: "=SUM(B2:B4)+#REF!",
        expectedAnswer: 4200,
        hints: [
          "Remove the broken +#REF! portion from the formula.",
          "Use =SUM(B2:B4) in cell B5.",
        ],
        solution: "=SUM(B2:B4)",
        explanation:
          "Cleaning up deleted references fixes #REF! errors immediately and restores regional totals.",
        cells: {
          A1: "Region", B1: "Revenue",
          A2: "East", B2: 1400,
          A3: "West", B3: 1800,
          A4: "North", B4: 1000,
          A5: "Total",
        },
      },
    ],
  },
  {
    worldNumber: 8,
    title: "Advanced Formulas",
    subtitle: "Conquer weighted arrays, rankings, branching, dynamic arrays, and the Final Boss.",
    topics: ["SUMPRODUCT", "LARGE/SMALL", "CHOOSE/SWITCH", "FILTER/UNIQUE", "Final Boss", "Fix #N/A"],
    levels: [
      {
        levelNumber: 1,
        title: "Portfolio Weighted Return (SUMPRODUCT)",
        description:
          "Calculate total invoice revenue across Unit Price (B2:B5) and Qty (C2:C5) in a single formula in cell C6.",
        targetCell: "C6",
        expectedAnswer: 2560,
        hints: [
          "Use SUMPRODUCT to multiply matching rows in B2:B5 and C2:C5 and total them.",
          "Use =SUMPRODUCT(B2:B5,C2:C5).",
        ],
        solution: "=SUMPRODUCT(B2:B5,C2:C5)",
        explanation:
          "SUMPRODUCT(B2:B5, C2:C5) multiplies each Price by its Qty and sums everything without needing a helper column.",
        cells: {
          A1: "Product", B1: "Price", C1: "Qty",
          A2: "Monitor", B2: 320, C2: 4,
          A3: "Keyboard", B3: 80, C3: 5,
          A4: "Headset", B4: 120, C4: 6,
          A5: "Webcam", B5: 80, C5: 2,
          A6: "Invoice Total",
        },
      },
      {
        levelNumber: 2,
        title: "Second Highest Sales (LARGE / SMALL)",
        description:
          "Find the 2nd highest store sales figure in B2:B6 and put the result in cell B7 using LARGE.",
        targetCell: "B7",
        expectedAnswer: 740,
        hints: [
          "LARGE(range, k) returns the k-th largest value (while SMALL returns the k-th smallest).",
          "Use =LARGE(B2:B6, 2) in cell B7.",
        ],
        solution: "=LARGE(B2:B6,2)",
        explanation:
          "LARGE(range, k) and SMALL(range, k) pull the k-th highest or lowest numbers directly—great for runner-up rankings and top-N KPIs.",
        cells: {
          A1: "Store", B1: "Sales",
          A2: "North", B2: 480,
          A3: "South", B3: 920,
          A4: "East", B4: 740,
          A5: "West", B5: 610,
          A6: "Central", B6: 530,
          A7: "2nd Highest",
        },
      },
      {
        levelNumber: 3,
        title: "Tier Label Mapping (CHOOSE / SWITCH)",
        description:
          "In cell C2, map Elena's numeric Tier code in B2 (1=\"Bronze\", 2=\"Silver\", 3=\"Gold\") to its text label using CHOOSE or SWITCH.",
        targetCell: "C2",
        expectedAnswer: "Silver",
        requiredRefs: ["B2"],
        hints: [
          "CHOOSE(index, val1, val2, val3) or SWITCH(B2, 1, \"Bronze\", 2, \"Silver\", 3, \"Gold\") maps codes cleanly.",
          "Use =CHOOSE(B2,\"Bronze\",\"Silver\",\"Gold\").",
        ],
        solution: '=CHOOSE(B2,"Bronze","Silver","Gold")',
        explanation:
          "CHOOSE picks from an ordered list by index (1, 2, 3), while SWITCH matches arbitrary keys cleanly without nested IFs.",
        cells: {
          A1: "Employee", B1: "TierCode", C1: "TierName",
          A2: "Elena", B2: 2,
          A3: "Marcus", B3: 1, C3: '=CHOOSE(B3,"Bronze","Silver","Gold")',
          A4: "Priya", B4: 3, C4: '=SWITCH(B4,1,"Bronze",2,"Silver",3,"Gold")',
        },
      },
      {
        levelNumber: 4,
        title: "Dynamic Array Filter (FILTER, SORT, UNIQUE)",
        description:
          "Use FILTER inside SUM in cell C7 to total order Amounts (C2:C6) where Region (B2:B6) is \"West\".",
        targetCell: "C7",
        expectedAnswer: 1350,
        hints: [
          "FILTER(C2:C6, B2:B6=\"West\") dynamically returns only West amounts; wrap it in SUM().",
          "Use =SUM(FILTER(C2:C6,B2:B6=\"West\")).",
        ],
        solution: '=SUM(FILTER(C2:C6,B2:B6="West"))',
        explanation:
          "Dynamic array functions (FILTER, SORT, UNIQUE) spill matching arrays that can be combined directly with SUM, COUNTA, or INDEX.",
        cells: {
          A1: "Order", B1: "Region", C1: "Amount",
          A2: "#801", B2: "West", C2: 450,
          A3: "#802", B3: "East", C3: 600,
          A4: "#803", B4: "West", C4: 550,
          A5: "#804", B5: "North", C5: 300,
          A6: "#805", B6: "West", C6: 350,
          A7: "West Filtered",
        },
      },
      {
        levelNumber: 5,
        title: "Final Boss: Executive Business Report",
        description:
          "Column F computes Net Revenue per order (=Units*Price*(1-Discount)). In cell F6, compute total \"East\" region Net Revenue rounded to 2 decimals.",
        targetCell: "F6",
        expectedAnswer: 3680,
        hints: [
          "Use SUMIF or SUMIFS over F2:F5 where B2:B5 = \"East\", wrapped in ROUND(..., 2) (or plain SUMIF).",
          "Use =ROUND(SUMIFS(F2:F5,B2:B5,\"East\"),2) or =SUMIF(B2:B5,\"East\",F2:F5).",
        ],
        solution: '=ROUND(SUMIFS(F2:F5,B2:B5,"East"),2)',
        explanation:
          "Combining row-level net revenue formulas with ROUND(SUMIFS(...), 2) delivers clean, audit-ready executive reporting.",
        cells: {
          A1: "Product", B1: "Region", C1: "Units", D1: "Price", E1: "Disc", F1: "Net",
          A2: "Laptop", B2: "East", C2: 4, D2: 800, E2: 0.1, F2: "=C2*D2*(1-E2)",
          A3: "Desk", B3: "West", C3: 3, D3: 400, E3: 0, F3: "=C3*D3*(1-E3)",
          A4: "Chair", B4: "East", C4: 5, D4: 200, E4: 0.2, F4: "=C4*D4*(1-E4)",
          A5: "Monitor", B5: "West", C5: 2, D5: 300, E5: 0.1, F5: "=C5*D5*(1-E5)",
          E6: "East Total",
        },
      },
      {
        levelNumber: 6,
        isBonus: true,
        title: "Bonus: Fix the #N/A Error",
        description:
          "Cell E2 shows #N/A because VLOOKUP searches for \"SKU-999\". Repair E2 to look up the valid SKU in cell E1 (\"SKU-102\").",
        targetCell: "E2",
        initialFormula: '=VLOOKUP("SKU-999",A2:C4,3,FALSE)',
        expectedAnswer: 249,
        requiredRefs: ["E1"],
        hints: [
          "\"SKU-999\" isn't in A2:C4; point VLOOKUP to E1 instead.",
          "Use =VLOOKUP(E1,A2:C4,3,FALSE).",
        ],
        solution: "=VLOOKUP(E1,A2:C4,3,FALSE)",
        explanation:
          "Dynamic cell references like E1 prevent #N/A lookup bugs and make report lookups reusable across products.",
        cells: {
          A1: "SKU", B1: "Item", C1: "Price", E1: "SKU-102",
          A2: "SKU-101", B2: "Hub", C2: 49,
          A3: "SKU-102", B3: "Monitor", C3: 249,
          A4: "SKU-103", B4: "Keyboard", C4: 89,
        },
      },
    ],
  },
];
