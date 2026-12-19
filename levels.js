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

// Campaign extension. Each case uses one worksheet for five tasks and a repair.
// Each task stores its prompt, solution, answer and optional faulty starting formula.
(() => {
  const tips = {
    "ROUND": "The second argument sets decimal places. Negative values round to the left of the decimal point.",
    "ROUNDUP": "A partial unit still needs a whole unit of capacity. Round away from zero with zero decimal places.",
    "ROUNDDOWN": "Only count complete units. Discard the fractional part.",
    "MOD": "The remainder gives the position within a repeating cycle.",
    "ABS": "Use absolute value to measure distance without regard to direction.",
    "AND": "Every condition must hold for AND to return TRUE.",
    "OR": "One true condition is enough for OR.",
    "NOT": "Reverse the result of the test.",
    "IF": "Test the condition first, then place the true result before the false result.",
    "IFERROR": "Calculate the normal result first. Supply the fallback as the second argument.",
    "SUMIF": "Match the criterion against the first range and add the corresponding values.",
    "SUMIFS": "Put the amounts first, followed by one range and criterion pair per filter.",
    "COUNTIFS": "Count a row once only when all its criteria match.",
    "COUNTIF": "Put the condition after the range. Quote comparison operators.",
    "AVERAGEIF": "Only matching rows contribute to the total and the divisor.",
    "SUMPRODUCT": "Multiply matching entries row by row, then add the products.",
    "VLOOKUP": "Search the first column. Use 0 for an exact key or 1 for a sorted lower bound.",
    "HLOOKUP": "Search the top row and count rows from the top of the table.",
    "MATCH": "Use match type 0 for an exact position counted from one.",
    "INDEX": "Give INDEX a position relative to the selected range.",
    "TRIM": "Remove outer spaces and reduce repeated internal spaces to one.",
    "SUBSTITUTE": "Replace the exact separator. An empty string removes it.",
    "FIND": "The first character is position one. Exclude the separator from the result.",
    "MID": "Start counting at one and specify the number of characters to extract.",
    "LEFT": "Count characters from the beginning of the text.",
    "RIGHT": "Count characters from the end of the text.",
    "LEN": "Spaces and punctuation count toward text length.",
    "VALUE": "Convert extracted digits into a number before doing arithmetic.",
    "EDATE": "Shift a starting date by whole months. Short months end on their last valid day.",
    "EOMONTH": "An offset of zero gives the last day of the starting month.",
    "DATE": "Build a date in year, month, day order. Differences between dates are in days.",
    "WEEKDAY": "Return type 2 numbers Monday through Sunday from 1 to 7.",
    "LARGE": "Rank from the highest value with rank one at the top.",
    "SMALL": "Rank from the lowest value starting at one.",
    "MEDIAN": "For an even number of observations, average the two middle values.",
    "STDEV.S": "Sample deviation uses one fewer degree of freedom than the number of observations.",
    "PERCENTILE.INC": "Use a decimal from zero to one for the percentile.",
    "CORREL": "Supply two paired series in the same order.",
    "FV": "Use matching rate and payment periods. Enter deposits as cash outflows.",
    "PV": "Use a monthly rate and enter rents as outflows to obtain a positive present value.",
    "PMT": "The rate and duration must use the same period. Payments have the opposite sign to the principal.",
    "IRR": "Include the initial negative outlay and all subsequent receipts in chronological order.",
    "NPV": "NPV discounts its first cash flow by one period. Keep any time-zero amount outside the function.",
    "MAX": "MAX can enforce a lower bound by comparing a result with a minimum allowed value.",
    "MIN": "MIN can cap an amount by choosing the smaller of the result and the limit.",
    "SUM": "Use a range to include every entry between its endpoints.",
    "AVERAGE": "Divide the total by the number of numeric observations."
  };

  function addWorld(worldNumber, title, subtitle, topics, cells, tasks) {
    const levels = tasks.map(([task, solution, expectedAnswer, initialFormula], index) => {
      const refs = [...new Set(solution.match(/[A-F]\d+(?::[A-F]\d+)?/g))];
      const functions = [...new Set([...solution.matchAll(/([A-Z.]+)\(/g)].map(match => match[1]))];
      const tip = functions.map(name => tips[name]).find(Boolean) ||
        "Check the order of operations and the units of the result.";
      const display = typeof expectedAnswer === "number" ? Number(expectedAnswer.toFixed(6)) : expectedAnswer;
      return {
        levelNumber: index + 1,
        title: initialFormula ? "Bonus: Fix the Error" : task.length <= 35 ? task : title + " · Task " + (index + 1),
        description: (initialFormula ? "Repair the formula in B7. " : "Enter a formula in B7. ") + task + (typeof expectedAnswer === "boolean" ? " (TRUE or FALSE)." : "."),
        targetCell: "B7",
        cells: { ...cells },
        expectedAnswer,
        hints: [tip, "Check " + refs.join(", ") + (functions.length ? ". Try " + functions.join(" and ") : "") + "."],
        solution,
        explanation: tip + " Here, " + solution + " gives " + display + ".",
        ...(initialFormula ? { isBonus: true, initialFormula } : {}),
      };
    });
    window.FORMULA_QUEST_WORLDS.push({ worldNumber, title, subtitle, topics, levels });
  }

  addWorld(9, "Price Desk", "Round unit prices.", ["ROUND","SUM","Fix the Error"],
    {"A1":"Item","B1":"Cost","C1":"Units","A2":"Tea","B2":47,"C2":13,"A3":"Rice","B3":89,"C3":16,"A4":"Salt","B4":23,"C4":7,"A5":"Oil","B5":56,"C5":9}, [
      ["Tea unit cost to cents","=ROUND(B2/C2,2)",3.62],
      ["Rice unit cost to tenths","=ROUND(B3/C3,1)",5.6],
      ["Whole cost of three salt units","=ROUND(3*B4/C4,0)",10],
      ["Oil unit cost after 8% tax to cents","=ROUND(B5/C5*1.08,2)",6.72],
      ["Blended unit cost to cents","=ROUND(SUM(B2:B5)/SUM(C2:C5),2)",4.78],
      ["Tea lot cost to nearest ten","=ROUND(B2,-1)",50,"=ROUND(B3,-1)"],
    ]);

  addWorld(10, "Packing Line", "Buy whole cartons.", ["ROUNDUP","Fix the Error"],
    {"A1":"Line","B1":"Orders","C1":"Pack","A2":"Soap","B2":121,"C2":8,"A3":"Wax","B3":53,"C3":6,"A4":"Bags","B4":79,"C4":9,"A5":"Pens","B5":145,"C5":12}, [
      ["Cartons for soap","=ROUNDUP(B2/C2,0)",16],
      ["Wax cartons with 7 spare items","=ROUNDUP((B3+7)/C3,0)",10],
      ["Unused spaces after packing bags","=ROUNDUP(B4/C4,0)*C4-B4",2],
      ["Pen cartons for double demand","=ROUNDUP(2*B5/C5,0)",25],
      ["Separate cartons for soap and wax","=ROUNDUP(B2/C2,0)+ROUNDUP(B3/C3,0)",25],
      ["Bag cartons after 10 cancellations","=ROUNDUP((B4-10)/C4,0)",8,"=ROUNDUP((B4-10)/C4,1)"],
    ]);

  addWorld(11, "Van Capacity", "Count full loads.", ["ROUNDDOWN","MOD","Fix the Error"],
    {"A1":"Van","B1":"Cases","C1":"Limit","A2":"A","B2":83,"C2":12,"A3":"B","B3":156,"C3":20,"A4":"C","B4":97,"C4":15,"A5":"D","B5":63,"C5":11}, [
      ["Full loads for A","=ROUNDDOWN(B2/C2,0)",6],
      ["Cases left after full B loads","=MOD(B3,C3)",16],
      ["Cases in full C loads","=ROUNDDOWN(B4/C4,0)*C4",90],
      ["Full D loads reserving two slots per trip","=ROUNDDOWN(B5/(C5-2),0)",7],
      ["Full trips pooling A and B in van A","=ROUNDDOWN((B2+B3)/C2,0)",19],
      ["Full B trips after removing 22 cases","=ROUNDDOWN((B3-22)/C3,0)",6,"=ROUNDDOWN((B3-22)/C3,1)"],
    ]);

  addWorld(12, "Shift Rotation", "Assign recurring shifts.", ["MOD","ROUNDDOWN","Fix the Error"],
    {"A1":"Crew","B1":"Day","C1":"Cycle","A2":"Red","B2":19,"C2":4,"A3":"Blue","B3":28,"C3":6,"A4":"Gold","B4":37,"C4":5,"A5":"Green","B5":44,"C5":7}, [
      ["Red index counting from zero","=MOD(B2,C2)",3],
      ["Blue position counting from one","=MOD(B3-1,C3)+1",4],
      ["Days since Gold completed its last cycle","=MOD(B4,C4)",2],
      ["Days until Green reaches a cycle multiple","=MOD(-B5,C5)",5],
      ["Red position in ten days counting from one","=MOD(B2+9,C2)+1",1],
      ["Completed Blue cycles","=ROUNDDOWN(B3/C3,0)",4,"=ROUNDDOWN(B3/C3,1)"],
    ]);

  addWorld(13, "Loss Ledger", "Measure absolute differences.", ["ABS","SUM","MAX","Fix the Error"],
    {"A1":"Desk","B1":"Book","C1":"Actual","A2":"A","B2":551,"C2":512,"A3":"B","B3":402,"C3":430,"A4":"C","B4":195,"C4":149,"A5":"D","B5":365,"C5":384}, [
      ["Absolute discrepancy A","=ABS(B2-C2)",39],
      ["Signed variance B actual minus book","=C3-B3",28],
      ["Shortage C as fraction of book","=ABS(B4-C4)/B4",0.2358974359],
      ["Absolute net discrepancy","=ABS(SUM(B2:B5)-SUM(C2:C5))",38],
      ["Combined absolute errors A and B","=ABS(B2-C2)+ABS(B3-C3)",67],
      ["Largest absolute discrepancy C or D","=MAX(ABS(B4-C4),ABS(B5-C5))",46,"=MAX(ABS(B4-C4),ABS(B4-C5))"],
    ]);

  addWorld(14, "Margin Watch", "Compare markup and margin.", ["IFERROR","SUM","Fix the Error"],
    {"A1":"Plan","B1":"Cost","C1":"Price","A2":"Lite","B2":32,"C2":48,"A3":"Pro","B3":69,"C3":89,"A4":"Max","B4":80,"C4":75,"A5":"Trial","B5":12,"C5":0}, [
      ["Lite profit","=C2-B2",16],
      ["Pro margin as fraction of revenue","=(C3-B3)/C3",0.22471910112],
      ["Max markup as fraction of cost","=(C4-B4)/B4",-0.0625],
      ["Trial margin or zero if undefined","=IFERROR((C5-B5)/C5,0)",0],
      ["Overall margin across one of each","=1-SUM(B2:B5)/SUM(C2:C5)",0.089622641509],
      ["Price for 20% Lite margin","=B2/0.8",40,"=B3/0.8"],
    ]);

  addWorld(15, "Wholesale Mix", "Weight prices by volume.", ["SUM","SUMPRODUCT","Fix the Error"],
    {"A1":"Lot","B1":"Units","C1":"Price","A2":"Oak","B2":22,"C2":16,"A3":"Elm","B3":37,"C3":18,"A4":"Ash","B4":15,"C4":25,"A5":"Fir","B5":41,"C5":12}, [
      ["All units","=SUM(B2:B5)",115],
      ["Gross value","=SUMPRODUCT(B2:B5,C2:C5)",1885],
      ["Weighted unit price","=SUMPRODUCT(B2:B5,C2:C5)/SUM(B2:B5)",16.391304348],
      ["Share of value from Oak","=B2*C2/SUMPRODUCT(B2:B5,C2:C5)",0.18673740053],
      ["Weighted price excluding Fir","=SUMPRODUCT(B2:B4,C2:C4)/SUM(B2:B4)",18.824324324],
      ["Value after 6% discount","=SUMPRODUCT(B2:B5,C2:C5)*0.94",1771.9,"=SUMPRODUCT(B2:B4,C2:C5)*0.94"],
    ]);

  addWorld(16, "Returns Desk", "Check eligibility.", ["AND","OR","COUNTIFS","Fix the Error"],
    {"A1":"Order","B1":"Days","C1":"Sealed","D1":"Receipt","A2":"A","B2":18,"C2":"Yes","D2":"No","A3":"B","B3":33,"C3":"Yes","D3":"Yes","A4":"C","B4":8,"C4":"No","D4":"Yes","A5":"D","B5":26,"C5":"Yes","D5":"Yes"}, [
      ["A within 30 days","=B2<=30",true],
      ["B sealed and within 30 days","=AND(C3=\"Yes\",B3<=30)",false],
      ["C has receipt or seal","=OR(C4=\"Yes\",D4=\"Yes\")",true],
      ["D passes all three checks with 30 day limit","=AND(B5<=30,C5=\"Yes\",D5=\"Yes\")",true],
      ["A sealed and either receipted or under 14 days","=AND(C2=\"Yes\",OR(D2=\"Yes\",B2<14))",false],
      ["Count sealed returns within 30 days","=COUNTIFS(C2:C5,\"Yes\",B2:B5,\"<=30\")",2,"=COUNTIFS(C2:C4,\"Yes\",B2:B5,\"<=30\")"],
    ]);

  addWorld(17, "Dispatch", "Flag urgent orders.", ["OR","AND","IF","SUMIF","Fix the Error"],
    {"A1":"Route","B1":"Late","C1":"VIP","D1":"Km","A2":"Sea","B2":5,"C2":"No","D2":210,"A3":"Air","B3":0,"C3":"Yes","D3":980,"A4":"Road","B4":2,"C4":"No","D4":66,"A5":"Rail","B5":4,"C5":"Yes","D5":315}, [
      ["Sea late over 3 hours","=B2>3",true],
      ["Air late or VIP","=OR(B3>0,C3=\"Yes\")",true],
      ["Road under 100 km and late","=AND(D4<100,B4>0)",true],
      ["Rail VIP surcharge of 2 per km or zero","=IF(C5=\"Yes\",D5*2,0)",630],
      ["Sea fee 50 if VIP or late over 4 else 10","=IF(OR(C2=\"Yes\",B2>4),50,10)",50],
      ["Total km for late routes","=SUMIF(B2:B5,\">0\",D2:D5)",591,"=SUMIF(B2:B4,\">0\",D2:D5)"],
    ]);

  addWorld(18, "Access Review", "Exclude suspended users.", ["NOT","AND","OR","COUNTIFS","Fix the Error"],
    {"A1":"User","B1":"Role","C1":"Blocked","D1":"MFA","A2":"Ali","B2":"Admin","C2":"No","D2":"Yes","A3":"Sam","B3":"Guest","C3":"No","D3":"No","A4":"Jo","B4":"Admin","C4":"Yes","D4":"Yes","A5":"Kim","B5":"Staff","C5":"No","D5":"Yes"}, [
      ["Ali unblocked","=NOT(C2=\"Yes\")",true],
      ["Sam has MFA and access is unblocked","=AND(D3=\"Yes\",C3=\"No\")",false],
      ["Jo is an unblocked admin","=AND(B4=\"Admin\",NOT(C4=\"Yes\"))",false],
      ["Kim is staff or admin","=OR(B5=\"Staff\",B5=\"Admin\")",true],
      ["Count unblocked non-guests with MFA","=COUNTIFS(B2:B5,\"<>Guest\",C2:C5,\"No\",D2:D5,\"Yes\")",2],
      ["Unblocked admins","=COUNTIFS(B2:B5,\"Admin\",C2:C5,\"No\")",1,"=COUNTIFS(B2:B4,\"Admin\",C2:C5,\"No\")"],
    ]);

  addWorld(19, "Bonus Ladder", "Apply payout tiers.", ["MAX","IF","MIN","AND","Fix the Error"],
    {"A1":"Rep","B1":"Sales","C1":"Goal","A2":"Mia","B2":980,"C2":1000,"A3":"Jay","B3":1450,"C3":1300,"A4":"Zed","B4":2100,"C4":1500,"A5":"Eva","B5":930,"C5":900}, [
      ["Mia goal gap goal minus sales","=C2-B2",20],
      ["Jay bonus 5% of excess only","=MAX(0,B3-C3)*0.05",7.5],
      ["Zed payout 200 at 120% of goal or 80 at goal else zero","=IF(B4>=C4*1.2,200,IF(B4>=C4,80,0))",200],
      ["Eva rate 6% at goal else 2% as decimal","=IF(B5>=C5,0.06,0.02)",0.06],
      ["Jay payout 10% of excess capped at 12","=MIN(12,MAX(0,B3-C3)*0.1)",12],
      ["Mia reaches 90% but misses goal","=AND(B2>=C2*0.9,B2<C2)",true,"=AND(#REF!>=C2*0.9,B2<C2)"],
    ]);

  addWorld(20, "Exam Board", "Handle borderline passes.", ["OR","AND","MIN","AVERAGE","COUNTIFS","Fix the Error"],
    {"A1":"Name","B1":"Test","C1":"Lab","A2":"Ari","B2":58,"C2":76,"A3":"Dev","B3":81,"C3":47,"A4":"Bo","B4":49,"C4":84,"A5":"Liv","B5":91,"C5":96}, [
      ["Ari passes either at 60","=OR(B2>=60,C2>=60)",true],
      ["Dev passes both at 50","=AND(B3>=50,C3>=50)",false],
      ["Bo weighted mark with test at 70%","=B4*0.7+C4*0.3",59.5],
      ["Liv earns honors with both at least 85","=MIN(B5,C5)>=85",true],
      ["Ari passes with mean at least 65 and neither below 50","=AND(AVERAGE(B2:C2)>=65,MIN(B2:C2)>=50)",true],
      ["Number passing both at 60","=COUNTIFS(B2:B5,\">=60\",C2:C5,\">=60\")",1,"=COUNTIFS(B2:B4,\">=60\",C2:C5,\">=60\")"],
    ]);

  addWorld(21, "Cold Chain", "Detect unsafe readings.", ["MIN","MAX","AND","COUNTIFS","OR","Fix the Error"],
    {"A1":"Bay","B1":"Low","C1":"High","A2":"A","B2":3,"C2":7,"A3":"B","B3":-1,"C3":5,"A4":"C","B4":6,"C4":11,"A5":"D","B5":2,"C5":8}, [
      ["Lowest temperature","=MIN(B2:B5)",-1],
      ["Highest temperature","=MAX(C2:C5)",11],
      ["Bay C swing","=C4-B4",5],
      ["Bay D stays within 2 to 8 inclusive","=AND(B5>=2,C5<=8)",true],
      ["Count bays outside 2 to 8","=4-COUNTIFS(B2:B5,\">=2\",C2:C5,\"<=8\")",2],
      ["Bay B breached either limit 2 or 8","=OR(B3<2,C3>8)",true,"=OR(B4<2,C3>8)"],
    ]);

  addWorld(22, "Claims Desk", "Prioritize exceptions.", ["AND","OR","IF","SUMIFS","COUNTIFS","Fix the Error"],
    {"A1":"Claim","B1":"Days","C1":"Value","D1":"Risk","A2":"P","B2":8,"C2":850,"D2":"Low","A3":"Q","B3":22,"C3":1450,"D3":"High","A4":"R","B4":14,"C4":640,"D4":"High","A5":"S","B5":31,"C5":220,"D5":"Low"}, [
      ["P exceeds 7 days","=B2>7",true],
      ["Q high risk over 1000","=AND(D3=\"High\",C3>1000)",true],
      ["R aged over 20 or high risk","=OR(B4>20,D4=\"High\")",true],
      ["S reserve 30% after 30 days else 10%","=C5*IF(B5>30,0.3,0.1)",66],
      ["Total high risk value aged at least 14 days","=SUMIFS(C2:C5,D2:D5,\"High\",B2:B5,\">=14\")",2090],
      ["Count low risk claims under 10 days","=COUNTIFS(D2:D5,\"Low\",B2:B5,\"<10\")",1,"=COUNTIFS(D2:D4,\"Low\",B2:B5,\"<10\")"],
    ]);

  addWorld(23, "Store Receipts", "Total refunded sales.", ["SUMIF","SUMIFS","Fix the Error"],
    {"A1":"Shop","B1":"Type","C1":"Amount","A2":"East","B2":"Sale","C2":183,"A3":"West","B3":"Refund","C3":39,"A4":"East","B4":"Refund","C4":56,"A5":"West","B5":"Sale","C5":216}, [
      ["Refunds","=SUMIF(B2:B5,\"Refund\",C2:C5)",95],
      ["Sales","=SUMIF(B2:B5,\"Sale\",C2:C5)",399],
      ["Net receipts","=SUMIF(B2:B5,\"Sale\",C2:C5)-SUMIF(B2:B5,\"Refund\",C2:C5)",304],
      ["East net","=SUMIFS(C2:C5,A2:A5,\"East\",B2:B5,\"Sale\")-SUMIFS(C2:C5,A2:A5,\"East\",B2:B5,\"Refund\")",127],
      ["Refund share of gross sales","=SUMIF(B2:B5,\"Refund\",C2:C5)/SUMIF(B2:B5,\"Sale\",C2:C5)",0.2380952381],
      ["West activity including refunds as positive","=SUMIF(A2:A5,\"West\",C2:C5)",255,"=SUMIF(A2:A4,\"West\",C2:C5)"],
    ]);

  addWorld(24, "Attendance", "Count absences.", ["COUNTIF","COUNTIFS","SUMIF","AVERAGEIF","COUNTA","Fix the Error"],
    {"A1":"Class","B1":"Status","C1":"Minutes","A2":"Art","B2":"Late","C2":18,"A3":"Math","B3":"Absent","C3":60,"A4":"Art","B4":"Absent","C4":45,"A5":"Math","B5":"Late","C5":9}, [
      ["Absences","=COUNTIF(B2:B5,\"Absent\")",2],
      ["Delays above 15 minutes excluding absences","=COUNTIFS(B2:B5,\"Late\",C2:C5,\">15\")",1],
      ["Art absences","=COUNTIFS(A2:A5,\"Art\",B2:B5,\"Absent\")",1],
      ["Absence minutes","=SUMIF(B2:B5,\"Absent\",C2:C5)",105],
      ["Mean minutes for late students","=AVERAGEIF(B2:B5,\"Late\",C2:C5)",13.5],
      ["Fraction absent","=COUNTIF(B2:B5,\"Absent\")/COUNTA(A2:A5)",0.5,"=COUNTIF(#REF!,\"Absent\")/COUNTA(A2:A5)"],
    ]);

  addWorld(25, "Delivery Times", "Average late shipments.", ["AVERAGEIF","SUMIFS","COUNTIFS","COUNTIF","COUNT","Fix the Error"],
    {"A1":"Zone","B1":"LateKm","C1":"Delay","A2":"North","B2":7,"C2":12,"A3":"South","B3":0,"C3":0,"A4":"North","B4":16,"C4":25,"A5":"South","B5":4,"C5":6}, [
      ["Average positive delay","=AVERAGEIF(C2:C5,\">0\")",14.333333333],
      ["North mean delay","=AVERAGEIF(A2:A5,\"North\",C2:C5)",18.5],
      ["South mean excluding on-time trips","=SUMIFS(C2:C5,A2:A5,\"South\",C2:C5,\">0\")/COUNTIFS(A2:A5,\"South\",C2:C5,\">0\")",6],
      ["Mean late km when delay exceeds ten","=AVERAGEIF(C2:C5,\">10\",B2:B5)",11.5],
      ["Fraction delayed over ten","=COUNTIF(C2:C5,\">10\")/COUNT(C2:C5)",0.5],
      ["Average delay for trips below ten late km","=AVERAGEIF(B2:B5,\"<10\",C2:C5)",6,"=AVERAGEIF(B2:B4,\"<10\",C2:C5)"],
    ]);

  addWorld(26, "Territory Sales", "Filter by region and rep.", ["SUMIF","SUMIFS","COUNTIFS","Fix the Error"],
    {"A1":"Region","B1":"Rep","C1":"Revenue","A2":"West","B2":"May","C2":420,"A3":"East","B3":"May","C3":330,"A4":"East","B4":"Leo","C4":560,"A5":"East","B5":"May","C5":120}, [
      ["East total","=SUMIF(A2:A5,\"East\",C2:C5)",1010],
      ["May in East","=SUMIFS(C2:C5,A2:A5,\"East\",B2:B5,\"May\")",450],
      ["East deals over 300 in value","=SUMIFS(C2:C5,A2:A5,\"East\",C2:C5,\">300\")",890],
      ["Revenue outside East","=SUMIF(A2:A5,\"<>East\",C2:C5)",420],
      ["May share of East","=SUMIFS(C2:C5,A2:A5,\"East\",B2:B5,\"May\")/SUMIF(A2:A5,\"East\",C2:C5)",0.44554455446],
      ["May average in East","=SUMIFS(C2:C5,A2:A5,\"East\",B2:B5,\"May\")/COUNTIFS(A2:A5,\"East\",B2:B5,\"May\")",225,"=SUMIFS(C2:C4,A2:A5,\"East\",B2:B5,\"May\")/COUNTIFS(A2:A5,\"East\",B2:B5,\"May\")"],
    ]);

  addWorld(27, "Ticket Queue", "Count unresolved priorities.", ["COUNTIF","COUNTIFS","SUMIFS","Fix the Error"],
    {"A1":"Priority","B1":"State","C1":"Hours","A2":"High","B2":"Open","C2":6,"A3":"Low","B3":"Open","C3":33,"A4":"High","B4":"Closed","C4":19,"A5":"High","B5":"Open","C5":27}, [
      ["High priority count","=COUNTIF(A2:A5,\"High\")",3],
      ["Open high count","=COUNTIFS(A2:A5,\"High\",B2:B5,\"Open\")",2],
      ["Open over 24 hours count","=COUNTIFS(B2:B5,\"Open\",C2:C5,\">24\")",2],
      ["Open high over 8 hours count","=COUNTIFS(A2:A5,\"High\",B2:B5,\"Open\",C2:C5,\">8\")",1],
      ["Share of open tickets that are high","=COUNTIFS(A2:A5,\"High\",B2:B5,\"Open\")/COUNTIF(B2:B5,\"Open\")",0.66666666667],
      ["Open high hours","=SUMIFS(C2:C5,A2:A5,\"High\",B2:B5,\"Open\")",33,"=SUMIFS(C2:C4,A2:A5,\"High\",B2:B5,\"Open\")"],
    ]);

  addWorld(28, "Quality Lab", "Average accepted batches.", ["AVERAGEIF","SUMIFS","COUNTIFS","COUNTIF","AVERAGE","Fix the Error"],
    {"A1":"Line","B1":"Result","C1":"Purity","A2":"X","B2":"Pass","C2":97,"A3":"X","B3":"Fail","C3":74,"A4":"Y","B4":"Pass","C4":92,"A5":"X","B5":"Pass","C5":99}, [
      ["Mean passing purity","=AVERAGEIF(B2:B5,\"Pass\",C2:C5)",96],
      ["X passing purity mean","=SUMIFS(C2:C5,A2:A5,\"X\",B2:B5,\"Pass\")/COUNTIFS(A2:A5,\"X\",B2:B5,\"Pass\")",98],
      ["Mean above 95","=AVERAGEIF(C2:C5,\">95\")",98],
      ["X pass fraction","=COUNTIFS(A2:A5,\"X\",B2:B5,\"Pass\")/COUNTIF(A2:A5,\"X\")",0.66666666667],
      ["Passing mean less overall mean","=AVERAGEIF(B2:B5,\"Pass\",C2:C5)-AVERAGE(C2:C5)",5.5],
      ["Mean in inclusive band 90 to 98","=SUMIFS(C2:C5,C2:C5,\">=90\",C2:C5,\"<=98\")/COUNTIFS(C2:C5,\">=90\",C2:C5,\"<=98\")",94.5,"=SUMIFS(C2:C4,C2:C5,\">=90\",C2:C5,\"<=98\")/COUNTIFS(C2:C5,\">=90\",C2:C5,\"<=98\")"],
    ]);

  addWorld(29, "Monthly Close", "Sum between cutoff dates.", ["SUMIF","SUMIFS","DATE","Fix the Error"],
    {"A1":"Month","B1":"Day","C1":"Cash","A2":2,"B2":28,"C2":450,"A3":3,"B3":1,"C3":240,"A4":3,"B4":19,"C4":510,"A5":4,"B5":1,"C5":700}, [
      ["March receipts","=SUMIF(A2:A5,3,C2:C5)",750],
      ["March first half through day 15","=SUMIFS(C2:C5,A2:A5,3,B2:B5,\"<=15\")",240],
      ["First quarter cash","=SUMIFS(C2:C5,A2:A5,\">=1\",A2:A5,\"<=3\")",1200],
      ["Days from February entry to last March entry in 2028","=DATE(2028,A4,B4)-DATE(2028,A2,B2)",20],
      ["Cash on opening days after February","=SUMIFS(C2:C5,A2:A5,\">2\",B2:B5,1)",940],
      ["March share of first quarter","=SUMIF(A2:A5,3,C2:C5)/SUMIF(A2:A5,\"<=3\",C2:C5)",0.625,"=SUMIF(A2:A4,3,C2:C5)/SUMIF(A2:A5,\"<=3\",C2:C5)"],
    ]);

  addWorld(30, "Quota Review", "Compute qualifying share.", ["COUNTIF","COUNTIFS","SUMIFS","IFERROR","SUMIF","Fix the Error"],
    {"A1":"Team","B1":"Won","C1":"Amount","A2":"Red","B2":"Yes","C2":510,"A3":"Red","B3":"No","C3":630,"A4":"Blue","B4":"Yes","C4":430,"A5":"Red","B5":"Yes","C5":820}, [
      ["Win count","=COUNTIF(B2:B5,\"Yes\")",3],
      ["Red wins at least 500 count","=COUNTIFS(A2:A5,\"Red\",B2:B5,\"Yes\",C2:C5,\">=500\")",2],
      ["Red win fraction","=COUNTIFS(A2:A5,\"Red\",B2:B5,\"Yes\")/COUNTIF(A2:A5,\"Red\")",0.66666666667],
      ["Won amount above 500","=SUMIFS(C2:C5,B2:B5,\"Yes\",C2:C5,\">500\")",1330],
      ["Blue win rate above 600 or zero when no deals qualify","=IFERROR(COUNTIFS(A2:A5,\"Blue\",C2:C5,\">600\",B2:B5,\"Yes\")/COUNTIFS(A2:A5,\"Blue\",C2:C5,\">600\"),0)",0],
      ["Overall win fraction by value","=SUMIF(B2:B5,\"Yes\",C2:C5)/SUM(C2:C5)",0.73640167364,"=SUMIF(B2:B4,\"Yes\",C2:C5)/SUM(C2:C5)"],
    ]);

  addWorld(31, "Contact List", "Normalize spacing.", ["TRIM","LEN","UPPER","LEFT","FIND","Fix the Error"],
    {"A1":"Contact","B1":"City","A2":"Ana  Lee","B2":"Delhi","A3":"Jay   Roy","B3":"Pune","A4":"kim  FOX","B4":"Goa","A5":"Eva  Lin","B5":"Kochi"}, [
      ["Collapse spaces in A2","=TRIM(A2)","Ana Lee"],
      ["Count excess spaces in A3","=LEN(A3)-LEN(TRIM(A3))",2],
      ["Uppercase cleaned A4","=UPPER(TRIM(A4))","KIM FOX"],
      ["Join clean A5 and city with comma and space","=TRIM(A5)&\", \"&B5","Eva Lin, Kochi"],
      ["First name from A2","=LEFT(TRIM(A2),FIND(\" \",TRIM(A2))-1)","Ana"],
      ["Lowercase A3 with a dot between names","=LOWER(SUBSTITUTE(TRIM(A3),\" \",\".\"))","jay.roy","=LOWER(SUBSTITUTE(TRIM(A4),\" \",\".\"))"],
    ]);

  addWorld(32, "Product Tags", "Standardize case.", ["UPPER","LOWER","LEFT","RIGHT","SUBSTITUTE","Fix the Error"],
    {"A1":"Tag","B1":"Shade","A2":"Tee-Xl","B2":"Red","A3":"Cap-Sm","B3":"Blue","A4":"Shoe-Md","B4":"Tan","A5":"Bag-Lg","B5":"Plum"}, [
      ["Uppercase A2","=UPPER(A2)","TEE-XL"],
      ["Lowercase A3","=LOWER(A3)","cap-sm"],
      ["Uppercase first four letters of A4","=UPPER(LEFT(A4,4))","SHOE"],
      ["Lowercase A5 and shade joined by dash","=LOWER(A5&\"-\"&B5)","bag-lg-plum"],
      ["Uppercase size from A3","=UPPER(RIGHT(A3,2))","SM"],
      ["Uppercase A4 with dash removed","=UPPER(SUBSTITUTE(A4,\"-\",\"\"))","SHOEMD","=UPPER(SUBSTITUTE(A5,\"-\",\"\"))"],
    ]);

  addWorld(33, "Branch Codes", "Extract prefixes.", ["LEFT","FIND","LOWER","VALUE","RIGHT","Fix the Error"],
    {"A1":"Code","B1":"District","A2":"BLR-17","B2":"East","A3":"NY-213","B3":"West","A4":"SFO-06","B4":"Bay","A5":"DEL-101","B5":"North"}, [
      ["Three letter A2 prefix","=LEFT(A2,3)","BLR"],
      ["A3 before dash","=LEFT(A3,FIND(\"-\",A3)-1)","NY"],
      ["Lowercase A4 prefix","=LOWER(LEFT(A4,3))","sfo"],
      ["A5 prefix then slash and district","=LEFT(A5,3)&\"/\"&B5","DEL/North"],
      ["Numeric part after A3 dash as number","=VALUE(RIGHT(A3,LEN(A3)-FIND(\"-\",A3)))",213],
      ["Length before A5 dash","=FIND(\"-\",A5)-1",3,"=FIND(\"-\",#REF!)-1"],
    ]);

  addWorld(34, "Serial Numbers", "Read suffixes.", ["RIGHT","VALUE","MOD","Fix the Error"],
    {"A1":"Serial","B1":"Plant","A2":"KX7134","B2":"A","A3":"QP0089","B3":"B","A4":"YZ9120","B4":"C","A5":"JK4806","B5":"D"}, [
      ["Last four A2 characters as text","=RIGHT(A2,4)","7134"],
      ["A3 suffix as number","=VALUE(RIGHT(A3,4))",89],
      ["A4 last two digits plus one as number","=VALUE(RIGHT(A4,2))+1",21],
      ["Plant then dash and four A5 digits","=B5&\"-\"&RIGHT(A5,4)","D-4806"],
      ["Mask A2 prefix with two stars","=\"**\"&RIGHT(A2,4)","**7134"],
      ["Is A4 numeric suffix even","=MOD(VALUE(RIGHT(A4,4)),2)=0",true,"=MOD(VALUE(RIGHT(#REF!,4)),2)=0"],
    ]);

  addWorld(35, "Batch Labels", "Decode embedded dates.", ["VALUE","MID","RIGHT","ROUNDUP","Fix the Error"],
    {"A1":"Batch","A2":"X20250314","A3":"Y20261208","A4":"Z20241123","A5":"K20280719"}, [
      ["A2 year as number","=VALUE(MID(A2,2,4))",2025],
      ["A3 month as number","=VALUE(MID(A3,6,2))",12],
      ["A4 day as number","=VALUE(RIGHT(A4,2))",23],
      ["A5 quarter number","=ROUNDUP(VALUE(MID(A5,6,2))/3,0)",3],
      ["A2 as YYYY-MM-DD text","=MID(A2,2,4)&\"-\"&MID(A2,6,2)&\"-\"&RIGHT(A2,2)","2025-03-14"],
      ["A3 year plus two","=VALUE(MID(A3,2,4))+2",2028,"=VALUE(MID(A4,2,4))+2"],
    ]);

  addWorld(36, "Phone Book", "Remove separators.", ["SUBSTITUTE","LEN","Fix the Error"],
    {"A1":"Phone","A2":"555-012-3412","A3":"555.017.2121","A4":"(555)018-4433","A5":"555 013 4432"}, [
      ["Strip A2 dashes","=SUBSTITUTE(A2,\"-\",\"\")","5550123412"],
      ["Replace A3 dots with dashes","=SUBSTITUTE(A3,\".\",\"-\")","555-017-2121"],
      ["Remove both parentheses from A4","=SUBSTITUTE(SUBSTITUTE(A4,\"(\",\"\"),\")\",\"\")","555018-4433"],
      ["Remove spaces from A5","=SUBSTITUTE(A5,\" \",\"\")","5550134432"],
      ["Prefix cleaned A2 digits with +1","=\"+1\"&SUBSTITUTE(A2,\"-\",\"\")","+15550123412"],
      ["Count dots in A3","=LEN(A3)-LEN(SUBSTITUTE(A3,\".\",\"\"))",2,"=LEN(A4)-LEN(SUBSTITUTE(A3,\".\",\"\"))"],
    ]);

  addWorld(37, "Email Routing", "Extract domains.", ["FIND","LEFT","RIGHT","LEN","LOWER","Fix the Error"],
    {"A1":"Email","A2":"ana@oak.co","A3":"ben.j@elm.org","A4":"li@ash.net","A5":"DEV@PINE.COM"}, [
      ["Position of at sign in A2","=FIND(\"@\",A2)",4],
      ["Username in A3","=LEFT(A3,FIND(\"@\",A3)-1)","ben.j"],
      ["Domain in A4","=RIGHT(A4,LEN(A4)-FIND(\"@\",A4))","ash.net"],
      ["Lowercase domain in A5","=LOWER(RIGHT(A5,LEN(A5)-FIND(\"@\",A5)))","pine.com"],
      ["A3 username with dots replaced by spaces","=SUBSTITUTE(LEFT(A3,FIND(\"@\",A3)-1),\".\",\" \")","ben j"],
      ["Length of A2 domain","=LEN(A2)-FIND(\"@\",A2)",6,"=LEN(A3)-FIND(\"@\",A2)"],
    ]);

  addWorld(38, "Import Repair", "Rebuild malformed IDs.", ["TRIM","UPPER","SUBSTITUTE","LEFT","RIGHT","Fix the Error"],
    {"A1":"Raw","B1":"Region","A2":"ab  12","B2":"IN","A3":"cd-34","B3":"UK","A4":"xy56","B4":"US","A5":"zz  98","B5":"AU"}, [
      ["Collapse spaces in A2","=TRIM(A2)","ab 12"],
      ["Uppercase A3 without dash","=UPPER(SUBSTITUTE(A3,\"-\",\"\"))","CD34"],
      ["Insert dash after A4 letters","=LEFT(A4,2)&\"-\"&RIGHT(A4,2)","xy-56"],
      ["Region followed by uppercase A5 without spaces","=B5&UPPER(SUBSTITUTE(A5,\" \",\"\"))","AUZZ98"],
      ["A3 digits after dash as number or zero","=IFERROR(VALUE(MID(A3,FIND(\"-\",A3)+1,2)),0)",34],
      ["Uppercase A2 with spaces replaced by one dash","=UPPER(SUBSTITUTE(TRIM(A2),\" \",\"-\"))","AB-12","=UPPER(SUBSTITUTE(TRIM(A3),\" \",\"-\"))"],
    ]);

  addWorld(39, "Booking Desk", "Calculate stay length.", ["DATE","WEEKDAY","SUMPRODUCT","Fix the Error"],
    {"A1":"Guest","B1":"In","C1":"Out","D1":"Rate","A2":"Lee","B2":3,"C2":7,"D2":85,"A3":"Roy","B3":9,"C3":15,"D3":92,"A4":"Fox","B4":14,"C4":17,"D4":115,"A5":"Ali","B5":20,"C5":29,"D5":75}, [
      ["Lee nights in May 2027","=DATE(2027,5,C2)-DATE(2027,5,B2)",4],
      ["Roy room charge","=(C3-B3)*D3",552],
      ["Fox checkout weekday Monday as 1 in May 2027","=WEEKDAY(DATE(2027,5,C4),2)",1],
      ["Ali charge after one free night","=(C5-B5-1)*D5",600],
      ["All May room charges","=SUMPRODUCT(C2:C5,D2:D5)-SUMPRODUCT(B2:B5,D2:D5)",1912],
      ["Days between Lee checkout and Roy arrival","=B3-C2",2,"=B4-C2"],
    ]);

  addWorld(40, "Payroll Calendar", "Find month end.", ["DAY","EOMONTH","DATE","YEAR","WEEKDAY","Fix the Error"],
    {"A1":"Year","B1":"Month","C1":"Start","A2":2028,"B2":2,"C2":11,"A3":2027,"B3":4,"C3":16,"A4":2026,"B4":12,"C4":8,"A5":2025,"B5":9,"C5":22}, [
      ["Days in row 2 month","=DAY(EOMONTH(DATE(A2,B2,1),0))",29],
      ["Paid days from row 3 start through month end inclusive","=DAY(EOMONTH(DATE(A3,B3,1),0))-C3+1",15],
      ["Year after row 4 month ends","=YEAR(EOMONTH(DATE(A4,B4,1),0)+1)",2027],
      ["Row 5 month end weekday Monday as 1","=WEEKDAY(EOMONTH(DATE(A5,B5,1),0),2)",2],
      ["Days in three months starting row 2","=EOMONTH(DATE(A2,B2,1),2)-DATE(A2,B2,1)+1",90],
      ["Days left after row 4 start","=DAY(EOMONTH(DATE(A4,B4,1),0))-C4",23,"=DAY(EOMONTH(DATE(#REF!,B4,1),0))-C4"],
    ]);

  addWorld(41, "Subscriptions", "Schedule renewals.", ["DAY","EDATE","DATE","MONTH","YEAR","Fix the Error"],
    {"A1":"Month","B1":"Day","C1":"Term","A2":1,"B2":31,"C2":1,"A3":10,"B3":12,"C3":6,"A4":7,"B4":19,"C4":18,"A5":11,"B5":30,"C5":3}, [
      ["2027 row 2 renewal day after Term months","=DAY(EDATE(DATE(2027,A2,B2),C2))",28],
      ["2027 row 3 renewal month after Term months","=MONTH(EDATE(DATE(2027,A3,B3),C3))",4],
      ["2027 row 4 renewal year after Term months","=YEAR(EDATE(DATE(2027,A4,B4),C4))",2029],
      ["2027 row 5 term in days for Term months","=EDATE(DATE(2027,A5,B5),C5)-DATE(2027,A5,B5)",90],
      ["2027 row 3 month after two terms","=MONTH(EDATE(DATE(2027,A3,B3),2*C3))",10],
      ["2027 row 5 renewal day after Term months","=DAY(EDATE(DATE(2027,A5,B5),C5))",28,"=DAY(EDATE(DATE(2027,A4,B5),C5))"],
    ]);

  addWorld(42, "Service Windows", "Identify weekends.", ["WEEKDAY","DATE","IF","Fix the Error"],
    {"A1":"Year","B1":"Month","C1":"Day","A2":2027,"B2":5,"C2":8,"A3":2027,"B3":6,"C3":11,"A4":2028,"B4":1,"C4":2,"A5":2028,"B5":4,"C5":13}, [
      ["Row 2 weekday Monday as 1","=WEEKDAY(DATE(A2,B2,C2),2)",6],
      ["Row 3 falls on weekend","=WEEKDAY(DATE(A3,B3,C3),2)>5",false],
      ["Row 4 days to next Monday","=8-WEEKDAY(DATE(A4,B4,C4),2)",1],
      ["Row 5 weekend surcharge 25 else zero","=IF(WEEKDAY(DATE(A5,B5,C5),2)>5,25,0)",0],
      ["Row 3 weekday two days later Monday as 1","=WEEKDAY(DATE(A3,B3,C3)+2,2)",7],
      ["Row 4 is Sunday","=WEEKDAY(DATE(A4,B4,C4),2)=7",true,"=WEEKDAY(DATE(#REF!,B4,C4),2)=7"],
    ]);

  addWorld(43, "Night Shift", "Handle midnight rollover.", ["MOD","ROUND","SUM","Fix the Error"],
    {"A1":"Team","B1":"Start","C1":"End","D1":"BreakMin","A2":"A","B2":22,"C2":6,"D2":30,"A3":"B","B3":19,"C3":3,"D3":45,"A4":"C","B4":23,"C4":7,"D4":15,"A5":"D","B5":17,"C5":2,"D5":50}, [
      ["A elapsed hours across midnight","=MOD(C2-B2,24)",8],
      ["B paid hours excluding break","=MOD(C3-B3,24)-D3/60",7.25],
      ["C paid minutes","=MOD(C4-B4,24)*60-D4",465],
      ["D paid hours to tenths","=ROUND(MOD(C5-B5,24)-D5/60,1)",8.2],
      ["A and B paid hours combined","=MOD(C2-B2,24)+MOD(C3-B3,24)-SUM(D2:D3)/60",14.75],
      ["C finish hour after two extra hours","=MOD(C4+2,24)",9,"=MOD(C5+2,24)"],
    ]);

  addWorld(44, "Fiscal Calendar", "Assign quarters.", ["ROUNDUP","MOD","IF","MONTH","EDATE","Fix the Error"],
    {"A1":"Year","B1":"Month","A2":2026,"B2":2,"A3":2027,"B3":8,"A4":2028,"B4":12,"A5":2029,"B5":4}, [
      ["Row 2 calendar quarter","=ROUNDUP(B2/3,0)",1],
      ["Row 3 fiscal month with April as 1","=MOD(B3-4,12)+1",5],
      ["Row 4 fiscal quarter starting April","=ROUNDUP((MOD(B4-4,12)+1)/3,0)",3],
      ["Row 5 fiscal end year starting April","=A5+IF(B5>=4,1,0)",2030],
      ["Row 2 fiscal start year starting April","=A2-IF(B2<4,1,0)",2025],
      ["Row 4 month number five months later","=MONTH(EDATE(DATE(A4,B4,1),5))",5,"=MONTH(EDATE(DATE(#REF!,B4,1),5))"],
    ]);

  addWorld(45, "Warranty Office", "Check expiration.", ["YEAR","EDATE","DATE","MONTH","ROUNDUP","Fix the Error"],
    {"A1":"Year","B1":"Month","C1":"Cover","A2":2025,"B2":5,"C2":24,"A3":2026,"B3":9,"C3":18,"A4":2027,"B4":2,"C4":12,"A5":2024,"B5":11,"C5":36}, [
      ["Row 2 expiry year after Cover months","=YEAR(EDATE(DATE(A2,B2,1),C2))",2027],
      ["Row 3 expiry month after Cover months","=MONTH(EDATE(DATE(A3,B3,1),C3))",3],
      ["Row 4 expires before March 2028 after Cover months","=EDATE(DATE(A4,B4,1),C4)<DATE(2028,3,1)",true],
      ["Row 5 days from Jan 1 2027 to expiry assuming first day and Cover months","=EDATE(DATE(A5,B5,1),C5)-DATE(2027,1,1)",304],
      ["Row 2 expires in 2027 after six extra months of cover","=YEAR(EDATE(DATE(A2,B2,1),C2+6))=2027",true],
      ["Row 3 expiry quarter after Cover months","=ROUNDUP(MONTH(EDATE(DATE(A3,B3,1),C3))/3,0)",1,"=ROUNDUP(MONTH(EDATE(DATE(#REF!,B3,1),C3))/3,0)"],
    ]);

  addWorld(46, "Cohort Reports", "Group signups by month.", ["COUNTIF","COUNTIFS","Fix the Error"],
    {"A1":"Year","B1":"Month","C1":"Active","A2":2026,"B2":3,"C2":"Yes","A3":2027,"B3":3,"C3":"No","A4":2027,"B4":3,"C4":"Yes","A5":2027,"B5":4,"C5":"Yes"}, [
      ["March signups","=COUNTIF(B2:B5,3)",3],
      ["March 2027 signups","=COUNTIFS(A2:A5,2027,B2:B5,3)",2],
      ["Active March 2027 count","=COUNTIFS(A2:A5,2027,B2:B5,3,C2:C5,\"Yes\")",1],
      ["March 2027 active fraction","=COUNTIFS(A2:A5,2027,B2:B5,3,C2:C5,\"Yes\")/COUNTIFS(A2:A5,2027,B2:B5,3)",0.5],
      ["Active first quarter signups","=COUNTIFS(B2:B5,\"<=3\",C2:C5,\"Yes\")",2],
      ["Active 2027 signups after March","=COUNTIFS(A2:A5,2027,B2:B5,\">3\",C2:C5,\"Yes\")",1,"=COUNTIFS(A2:A4,2027,B2:B5,\">3\",C2:C5,\"Yes\")"],
    ]);

  addWorld(47, "Catalog", "Retrieve exact prices.", ["VLOOKUP","IFERROR","Fix the Error"],
    {"A1":"SKU","B1":"Price","C1":"Stock","A2":"K1","B2":17,"C2":45,"A3":"K2","B3":28,"C3":30,"A4":"K3","B4":49,"C4":22,"A5":"K4","B5":63,"C5":13}, [
      ["K2 price","=VLOOKUP(\"K2\",A2:C5,2,0)",28],
      ["K4 stock","=VLOOKUP(\"K4\",A2:C5,3,0)",13],
      ["Seven K3 units cost","=7*VLOOKUP(\"K3\",A2:C5,2,0)",343],
      ["Missing K8 price or zero","=IFERROR(VLOOKUP(\"K8\",A2:C5,2,0),0)",0],
      ["K1 stock value","=VLOOKUP(\"K1\",A2:C5,2,0)*VLOOKUP(\"K1\",A2:C5,3,0)",765],
      ["K4 price minus K2 price","=VLOOKUP(\"K4\",A2:C5,2,0)-VLOOKUP(\"K2\",A2:C5,2,0)",35,"=VLOOKUP(\"K4\",A2:C4,2,0)-VLOOKUP(\"K2\",A2:C5,2,0)"],
    ]);

  addWorld(48, "Freight Bands", "Apply weight brackets.", ["VLOOKUP","Fix the Error"],
    {"A1":"MinKg","B1":"Flat","C1":"PerKg","A2":0,"B2":6,"C2":4,"A3":10,"B3":12,"C3":3,"A4":25,"B4":19,"C4":2,"A5":50,"B5":30,"C5":1}, [
      ["Flat charge at 14 kg by minimum weight","=VLOOKUP(14,A2:C5,2,1)",12],
      ["Per kg at 25 kg","=VLOOKUP(25,A2:C5,3,1)",2],
      ["Variable charge for 42 kg","=42*VLOOKUP(42,A2:C5,3,1)",84],
      ["Flat plus variable for 55 kg","=VLOOKUP(55,A2:C5,2,1)+55*VLOOKUP(55,A2:C5,3,1)",85],
      ["Two separate 8 kg shipments including flat and variable fees","=2*(VLOOKUP(8,A2:C5,2,1)+8*VLOOKUP(8,A2:C5,3,1))",76],
      ["Flat charge at 49 kg","=VLOOKUP(49,A2:C5,2,1)",19,"=VLOOKUP(49,#REF!,2,1)"],
    ]);

  addWorld(49, "Rate Matrix", "Read horizontal tiers.", ["HLOOKUP","MAX","Fix the Error"],
    {"A1":"Plan","B1":"Lite","C1":"Plus","D1":"Max","A2":"Base","B2":19,"C2":36,"D2":57,"A3":"Extra","B3":4,"C3":3,"D3":2,"A4":"Cap","B4":10,"C4":20,"D4":30,"A5":"Setup","B5":12,"C5":9,"D5":6}, [
      ["Plus base","=HLOOKUP(\"Plus\",B1:D5,2,0)",36],
      ["Max cap","=HLOOKUP(\"Max\",B1:D5,4,0)",30],
      ["Lite cost for five extras alone","=5*HLOOKUP(\"Lite\",B1:D5,3,0)",20],
      ["Plus base and setup","=HLOOKUP(\"Plus\",B1:D5,2,0)+HLOOKUP(\"Plus\",B1:D5,5,0)",45],
      ["Max base plus extra fee per unit over cap for 38 units","=D2+MAX(0,38-D4)*D3",73],
      ["Lite setup","=HLOOKUP(\"Lite\",B1:D5,5,0)",12,"=HLOOKUP(\"Lite\",B1:D5,5,1)"],
    ]);

  addWorld(50, "Seat Finder", "Identify row position.", ["MATCH","INDEX","MAX","MIN","IFERROR","Fix the Error"],
    {"A1":"Seat","B1":"Guest","C1":"Fare","A2":"A6","B2":"Mina","C2":230,"A3":"B7","B3":"Ivo","C3":190,"A4":"D2","B4":"Lucy","C4":340,"A5":"G8","B5":"Chen","C5":270}, [
      ["Lucy position counting from 1","=MATCH(\"Lucy\",B2:B5,0)",3],
      ["B7 position","=MATCH(\"B7\",A2:A5,0)",2],
      ["Seat for Chen","=INDEX(A2:A5,MATCH(\"Chen\",B2:B5,0))","G8"],
      ["Guest paying most","=INDEX(B2:B5,MATCH(MAX(C2:C5),C2:C5,0))","Lucy"],
      ["Fare for Mina minus cheapest fare","=INDEX(C2:C5,MATCH(\"Mina\",B2:B5,0))-MIN(C2:C5)",40],
      ["Missing Kai position or zero","=IFERROR(MATCH(\"Kai\",B2:B5,0),0)",0,"=IFERROR(MATCH(\"Kai\",B2:B5,1),0)"],
    ]);

  addWorld(51, "Depot Stock", "Return indexed quantities.", ["INDEX","SUM","MATCH","MAX","MIN","Fix the Error"],
    {"A1":"Depot","B1":"Bolts","C1":"Nuts","A2":"Hill","B2":91,"C2":42,"A3":"Lake","B3":76,"C3":51,"A4":"Park","B4":83,"C4":67,"A5":"Bay","B5":24,"C5":55}, [
      ["Third depot bolts","=INDEX(B2:B5,3)",83],
      ["Second depot nuts via matrix","=INDEX(B2:C5,2,2)",51],
      ["Bay bolts plus nuts","=SUM(B5:C5)",79],
      ["Bolts at depot with most nuts","=INDEX(B2:B5,MATCH(MAX(C2:C5),C2:C5,0))",83],
      ["Depot with fewest bolts","=INDEX(A2:A5,MATCH(MIN(B2:B5),B2:B5,0))","Bay"],
      ["Hill nuts by name","=INDEX(C2:C5,MATCH(\"Hill\",A2:A5,0))",42,"=INDEX(C2:C5,MATCH(\"Hill\",A2:A5,1))"],
    ]);

  addWorld(52, "Reverse Directory", "Find IDs by name.", ["INDEX","MATCH","MAX","IFERROR","Fix the Error"],
    {"A1":"ID","B1":"Team","C1":"Name","A2":108,"B2":"Art","C2":"Lia","A3":132,"B3":"Tech","C3":"Roy","A4":147,"B4":"Ops","C4":"May","A5":183,"B5":"Tech","C5":"Bo"}, [
      ["ID for Roy","=INDEX(A2:A5,MATCH(\"Roy\",C2:C5,0))",132],
      ["May team","=INDEX(B2:B5,MATCH(\"May\",C2:C5,0))","Ops"],
      ["First Tech ID","=INDEX(A2:A5,MATCH(\"Tech\",B2:B5,0))",132],
      ["Name with highest ID","=INDEX(C2:C5,MATCH(MAX(A2:A5),A2:A5,0))","Bo"],
      ["Unknown Jay ID defaulting to zero","=IFERROR(INDEX(A2:A5,MATCH(\"Jay\",C2:C5,0)),0)",0],
      ["Bo ID minus Lia ID","=INDEX(A2:A5,MATCH(\"Bo\",C2:C5,0))-INDEX(A2:A5,MATCH(\"Lia\",C2:C5,0))",75,"=INDEX(A2:A4,MATCH(\"Bo\",C2:C5,0))-INDEX(A2:A5,MATCH(\"Lia\",C2:C5,0))"],
    ]);

  addWorld(53, "Missing Orders", "Handle absent keys.", ["IFERROR","VLOOKUP","AVERAGE","MATCH","Fix the Error"],
    {"A1":"Order","B1":"Paid","C1":"Due","A2":"R1","B2":70,"C2":85,"A3":"R3","B3":56,"C3":65,"A4":"R5","B4":90,"C4":90,"A5":"R6","B5":30,"C5":64}, [
      ["R3 paid or zero","=IFERROR(VLOOKUP(\"R3\",A2:C5,2,0),0)",56],
      ["R2 due or Missing","=IFERROR(VLOOKUP(\"R2\",A2:C5,3,0),\"Missing\")","Missing"],
      ["R6 outstanding","=C5-VLOOKUP(\"R6\",A2:C5,2,0)",34],
      ["R4 due default to mean due","=IFERROR(VLOOKUP(\"R4\",A2:C5,3,0),AVERAGE(C2:C5))",76],
      ["R5 paid fraction or zero if undefined","=IFERROR(VLOOKUP(\"R5\",A2:C5,2,0)/VLOOKUP(\"R5\",A2:C5,3,0),0)",1],
      ["R1 position or zero","=IFERROR(MATCH(\"R1\",A2:A5,0),0)",1,"=IFERROR(MATCH(\"R1\",A2:A5,1),0)"],
    ]);

  addWorld(54, "Fare Grid", "Resolve two axes.", ["INDEX","MATCH","MIN","MAX","Fix the Error"],
    {"A1":"From","B1":"Hill","C1":"Pier","D1":"Park","A2":"East","B2":9,"C2":14,"D2":18,"A3":"West","B3":16,"C3":11,"D3":13,"A4":"North","B4":21,"C4":12,"D4":17,"A5":"South","B5":15,"C5":22,"D5":26}, [
      ["East to Pier by destination","=INDEX(B2:D2,1,MATCH(\"Pier\",B1:D1,0))",14],
      ["West to Park by origin","=INDEX(D2:D5,MATCH(\"West\",A2:A5,0))",13],
      ["North to Hill by both labels","=INDEX(B2:D5,MATCH(\"North\",A2:A5,0),MATCH(\"Hill\",B1:D1,0))",21],
      ["Cheapest destination from South","=INDEX(B1:D1,1,MATCH(MIN(B5:D5),B5:D5,0))","Hill"],
      ["Most expensive origin for Pier","=INDEX(A2:A5,MATCH(MAX(C2:C5),C2:C5,0))","South"],
      ["Three North to Park fares","=3*INDEX(B2:D5,MATCH(\"North\",A2:A5,0),MATCH(\"Park\",B1:D1,0))",51,"=3*INDEX(B2:D5,MATCH(\"North\",A2:A5,1),MATCH(\"Park\",B1:D1,0))"],
    ]);

  addWorld(55, "Vendor Audit", "Compare quoted and contract rates.", ["INDEX","MATCH","IF","SUMPRODUCT","MAX","Fix the Error"],
    {"A1":"Vendor","B1":"Rate","C1":"Quote","D1":"Qty","A2":"Ace","B2":12,"C2":13,"D2":70,"A3":"Zen","B3":20,"C3":18,"D3":36,"A4":"Pax","B4":15,"C4":19,"D4":45,"A5":"Uma","B5":18,"C5":18,"D5":81}, [
      ["Zen contract rate by name","=INDEX(B2:B5,MATCH(\"Zen\",A2:A5,0))",20],
      ["Ace total overcharge","=(C2-B2)*D2",70],
      ["Pax quote premium as fraction of rate","=C4/INDEX(B2:B5,MATCH(\"Pax\",A2:A5,0))-1",0.26666666667],
      ["Uma status Match or Review","=IF(C5=B5,\"Match\",\"Review\")","Match"],
      ["Net overcharge across all vendors","=SUMPRODUCT(C2:C5,D2:D5)-SUMPRODUCT(B2:B5,D2:D5)",178],
      ["Vendor with highest quote","=INDEX(A2:A5,MATCH(MAX(C2:C5),C2:C5,0))","Pax","=INDEX(A2:A5,MATCH(MAX(C2:C5),C2:C5,1))"],
    ]);

  addWorld(56, "Pay Distribution", "Find median wages.", ["MEDIAN","MAX","MIN","AVERAGE","COUNTIF","Fix the Error"],
    {"A1":"Team","B1":"Wage","A2":"A","B2":28,"A3":"B","B3":42,"A4":"A","B4":34,"A5":"B","B5":76}, [
      ["Median wage","=MEDIAN(B2:B5)",38],
      ["Wage range","=MAX(B2:B5)-MIN(B2:B5)",48],
      ["Mean minus median","=AVERAGE(B2:B5)-MEDIAN(B2:B5)",7],
      ["Count above median","=COUNTIF(B2:B5,\">\"&MEDIAN(B2:B5))",2],
      ["Team A mean as fraction of median","=AVERAGEIF(A2:A5,\"A\",B2:B5)/MEDIAN(B2:B5)",0.81578947368],
      ["Upper quartile inclusive","=PERCENTILE.INC(B2:B5,0.75)",50.5,"=PERCENTILE.INC(B2:B4,0.75)"],
    ]);

  addWorld(57, "Sales Podium", "Locate runners-up.", ["LARGE","INDEX","MATCH","MAX","SUM","Fix the Error"],
    {"A1":"Rep","B1":"Sales","A2":"Lee","B2":432,"A3":"Sid","B3":791,"A4":"Ria","B4":574,"A5":"Ben","B5":610}, [
      ["Runner-up sales","=LARGE(B2:B5,2)",610],
      ["Third place rep","=INDEX(A2:A5,MATCH(LARGE(B2:B5,3),B2:B5,0))","Ria"],
      ["Lead over runner-up","=MAX(B2:B5)-LARGE(B2:B5,2)",181],
      ["Top two share","=(MAX(B2:B5)+LARGE(B2:B5,2))/SUM(B2:B5)",0.58205234732],
      ["Sales Lee needs to beat third place by one","=LARGE(B2:B5,3)-B2+1",143],
      ["Second highest rep","=INDEX(A2:A5,MATCH(LARGE(B2:B5,2),B2:B5,0))","Ben","=INDEX(A2:A4,MATCH(LARGE(B2:B5,2),B2:B5,0))"],
    ]);

  addWorld(58, "Fastest Routes", "Compare best times.", ["SMALL","INDEX","MATCH","MIN","MAX","Fix the Error"],
    {"A1":"Route","B1":"Minutes","C1":"Cost","A2":"Hill","B2":43,"C2":28,"A3":"Park","B3":29,"C3":54,"A4":"Port","B4":38,"C4":48,"A5":"Bay","B5":31,"C5":45}, [
      ["Second fastest minutes","=SMALL(B2:B5,2)",31],
      ["Fastest route name","=INDEX(A2:A5,MATCH(MIN(B2:B5),B2:B5,0))","Park"],
      ["Mean of two fastest","=(MIN(B2:B5)+SMALL(B2:B5,2))/2",30],
      ["Cost of third fastest","=INDEX(C2:C5,MATCH(SMALL(B2:B5,3),B2:B5,0))",48],
      ["Extra cost of fastest versus cheapest","=INDEX(C2:C5,MATCH(MIN(B2:B5),B2:B5,0))-MIN(C2:C5)",26],
      ["Spread between two slowest","=MAX(B2:B5)-SMALL(B2:B5,3)",5,"=MAX(B3:B5)-SMALL(B2:B5,3)"],
    ]);

  addWorld(59, "Demand Spread", "Measure sample variation.", ["STDEV.S","VAR.S","STDEV.P","AVERAGE","IF","Fix the Error"],
    {"A1":"Week","B1":"East","C1":"West","A2":1,"B2":53,"C2":75,"A3":2,"B3":70,"C3":68,"A4":3,"B4":49,"C4":89,"A5":4,"B5":85,"C5":71}, [
      ["East sample deviation","=STDEV.S(B2:B5)",16.560495162],
      ["West sample variance","=VAR.S(C2:C5)",86.25],
      ["East population deviation","=STDEV.P(B2:B5)",14.341809509],
      ["East sample deviation divided by mean","=STDEV.S(B2:B5)/AVERAGE(B2:B5)",0.25775089746],
      ["Region with higher sample deviation East or West","=IF(STDEV.S(B2:B5)>STDEV.S(C2:C5),\"East\",\"West\")","East"],
      ["West mean plus two sample deviations","=AVERAGE(C2:C5)+2*STDEV.S(C2:C5)",94.324175621,"=AVERAGE(C2:C4)+2*STDEV.S(C2:C5)"],
    ]);

  addWorld(60, "Service Targets", "Estimate percentile thresholds.", ["PERCENTILE.INC","COUNTIF","INDEX","MATCH","LARGE","Fix the Error"],
    {"A1":"Queue","B1":"Wait","A2":"A","B2":13,"A3":"B","B3":28,"A4":"C","B4":6,"A5":"D","B5":19}, [
      ["Inclusive 90th percentile","=PERCENTILE.INC(B2:B5,0.9)",25.3],
      ["Inclusive lower quartile","=PERCENTILE.INC(B2:B5,0.25)",11.25],
      ["Inclusive interquartile range","=PERCENTILE.INC(B2:B5,0.75)-PERCENTILE.INC(B2:B5,0.25)",10],
      ["Count above inclusive 80th percentile","=COUNTIF(B2:B5,\">\"&PERCENTILE.INC(B2:B5,0.8))",1],
      ["Queue nearest maximum wait from below excluding maximum","=INDEX(A2:A5,MATCH(LARGE(B2:B5,2),B2:B5,0))","D"],
      ["Median wait as fraction of maximum","=MEDIAN(B2:B5)/MAX(B2:B5)",0.57142857143,"=MEDIAN(B2:B4)/MAX(B2:B5)"],
    ]);

  addWorld(61, "Ad Performance", "Measure association.", ["CORREL","SUM","SLOPE","INDEX","MATCH","Fix the Error"],
    {"A1":"Ad","B1":"Spend","C1":"Clicks","A2":"A","B2":35,"C2":112,"A3":"B","B3":47,"C3":180,"A4":"C","B4":69,"C4":162,"A5":"D","B5":89,"C5":316}, [
      ["Spend and click correlation","=CORREL(B2:B5,C2:C5)",0.87605643747],
      ["Total cost per click","=SUM(B2:B5)/SUM(C2:C5)",0.31168831169],
      ["Squared correlation","=CORREL(B2:B5,C2:C5)^2",0.76747488163],
      ["Correlation excluding D","=CORREL(B2:B4,C2:C4)",0.58159223824],
      ["Regression slope of clicks against spend","=SLOPE(C2:C5,B2:B5)",3.1946386946],
      ["Ad with most clicks","=INDEX(A2:A5,MATCH(MAX(C2:C5),C2:C5,0))","D","=INDEX(A2:A4,MATCH(MAX(C2:C5),C2:C5,0))"],
    ]);

  addWorld(62, "Score Calibration", "Standardize results.", ["AVERAGE","STDEV.S","STDEV.P","Fix the Error"],
    {"A1":"Pupil","B1":"Score","A2":"Ann","B2":61,"A3":"Joe","B3":74,"A4":"Ray","B4":89,"A5":"Eva","B5":98}, [
      ["Class mean","=AVERAGE(B2:B5)",80.5],
      ["Joe distance above mean signed","=B3-AVERAGE(B2:B5)",-6.5],
      ["Ray sample z score","=(B4-AVERAGE(B2:B5))/STDEV.S(B2:B5)",0.52019155216],
      ["Eva population z score","=(B5-AVERAGE(B2:B5))/STDEV.P(B2:B5)",1.2366641933],
      ["Ann scaled to mean 50 and sample deviation 10","=50+10*(B2-AVERAGE(B2:B5))/STDEV.S(B2:B5)",38.066193803],
      ["Raw score one sample deviation below mean","=AVERAGE(B2:B5)-STDEV.S(B2:B5)",64.159865362,"=AVERAGE(B2:B4)-STDEV.S(B2:B5)"],
    ]);

  addWorld(63, "Outlier Review", "Flag unusual readings.", ["MEDIAN","ABS","AVERAGE","STDEV.S","COUNTIF","Fix the Error"],
    {"A1":"Probe","B1":"Reading","A2":"P","B2":21,"A3":"Q","B3":24,"A4":"R","B4":20,"A5":"S","B5":57}, [
      ["Median reading","=MEDIAN(B2:B5)",22.5],
      ["S absolute distance from median","=ABS(B5-MEDIAN(B2:B5))",34.5],
      ["S exceeds one sample deviation from mean","=ABS(B5-AVERAGE(B2:B5))>STDEV.S(B2:B5)",true],
      ["Count above mean plus one sample deviation","=COUNTIF(B2:B5,\">\"&(AVERAGE(B2:B5)+STDEV.S(B2:B5)))",1],
      ["Average excluding highest observation","=(SUM(B2:B5)-MAX(B2:B5))/(COUNT(B2:B5)-1)",21.666666667],
      ["Probe with smallest reading","=INDEX(A2:A5,MATCH(MIN(B2:B5),B2:B5,0))","R","=INDEX(A3:A5,MATCH(MIN(B2:B5),B2:B5,0))"],
    ]);

  addWorld(64, "Cash Flow", "Calculate operating surplus.", ["SUMIF","SUMIFS","Fix the Error"],
    {"A1":"Flow","B1":"Amount","C1":"Week","A2":"In","B2":750,"C2":1,"A3":"Out","B3":320,"C3":1,"A4":"In","B4":630,"C4":2,"A5":"Out","B5":940,"C5":2}, [
      ["Total receipts","=SUMIF(A2:A5,\"In\",B2:B5)",1380],
      ["Total payments","=SUMIF(A2:A5,\"Out\",B2:B5)",1260],
      ["Net operating flow","=SUMIF(A2:A5,\"In\",B2:B5)-SUMIF(A2:A5,\"Out\",B2:B5)",120],
      ["Week two net","=SUMIFS(B2:B5,C2:C5,2,A2:A5,\"In\")-SUMIFS(B2:B5,C2:C5,2,A2:A5,\"Out\")",-310],
      ["Closing balance starting with 800","=800+SUMIF(A2:A5,\"In\",B2:B5)-SUMIF(A2:A5,\"Out\",B2:B5)",920],
      ["Payments as fraction of receipts","=SUMIF(A2:A5,\"Out\",B2:B5)/SUMIF(A2:A5,\"In\",B2:B5)",0.91304347826,"=SUMIF(A2:A4,\"Out\",B2:B5)/SUMIF(A2:A5,\"In\",B2:B5)"],
    ]);

  addWorld(65, "Break Even", "Find minimum viable sales.", ["ROUNDUP","IFERROR","Fix the Error"],
    {"A1":"Plan","B1":"Fixed","C1":"Price","D1":"UnitCost","A2":"A","B2":950,"C2":31,"D2":12,"A3":"B","B3":1380,"C3":54,"D3":28,"A4":"C","B4":870,"C4":22,"D4":22,"A5":"D","B5":1460,"C5":57,"D5":29}, [
      ["A unit contribution","=C2-D2",19],
      ["B minimum whole units to break even","=ROUNDUP(B3/(C3-D3),0)",54],
      ["C break even units or Impossible if undefined","=IFERROR(ROUNDUP(B4/(C4-D4),0),\"Impossible\")","Impossible"],
      ["D units for 500 profit rounded up","=ROUNDUP((B5+500)/(C5-D5),0)",70],
      ["A break even units after price cut of 10% rounded up","=ROUNDUP(B2/(C2*0.9-D2),0)",60],
      ["B profit at 100 units","=100*(C3-D3)-B3",1220,"=100*(C4-D3)-B3"],
    ]);

  addWorld(66, "Savings Plan", "Project deposits.", ["FV","Fix the Error"],
    {"A1":"Plan","B1":"APRpct","C1":"Years","D1":"Monthly","A2":"A","B2":6,"C2":3,"D2":120,"A3":"B","B3":8,"C3":5,"D3":240,"A4":"C","B4":5,"C4":7,"D4":350,"A5":"D","B5":9,"C5":4,"D5":180}, [
      ["A total deposits without interest","=D2*C2*12",4320],
      ["B final savings monthly compounding end deposits","=FV(B3/1200,C3*12,-D3)",17634.445499],
      ["C final savings monthly compounding start deposits","=FV(B4/1200,C4*12,-D4,0,1)",35261.341005],
      ["D interest earned monthly compounding end deposits","=FV(B5/1200,C5*12,-D5)-D5*C5*12",1713.7279995],
      ["A final savings with 500 opening monthly compounding end deposits","=FV(B2/1200,C2*12,-D2,-500)",5318.6728582],
      ["B final savings with double end deposits monthly","=FV(B3/1200,C3*12,-2*D3)",35268.890998,"=FV(B4/1200,C3*12,-2*D3)"],
    ]);

  addWorld(67, "Loan Desk", "Calculate installments.", ["PMT","Fix the Error"],
    {"A1":"Loan","B1":"Amount","C1":"APRpct","D1":"Years","A2":"X","B2":24000,"C2":6,"D2":4,"A3":"Y","B3":78000,"C3":9,"D3":7,"A4":"Z","B4":15000,"C4":5,"D4":3,"A5":"W","B5":42000,"C5":8,"D5":6}, [
      ["X positive monthly installment","=-PMT(C2/1200,D2*12,B2)",563.64069715],
      ["Y first month interest","=B3*C3/1200",585],
      ["Z total monthly payments as positive amount","=-PMT(C4/1200,D4*12,B4)*D4*12",16184.284437],
      ["W total interest with monthly payments","=-PMT(C5/1200,D5*12,B5)*D5*12-B5",11020.519611],
      ["X positive monthly payment after 20% down","=-PMT(C2/1200,D2*12,B2*0.8)",450.91255772],
      ["Y positive annual payment at annual frequency","=-PMT(C3/100,D3,B3)",15497.860313,"=-PMT(C4/100,D3,B3)"],
    ]);

  addWorld(68, "Lease Review", "Discount payments.", ["PV","Fix the Error"],
    {"A1":"Lease","B1":"Monthly","C1":"Months","D1":"APRpct","A2":"A","B2":430,"C2":24,"D2":6,"A3":"B","B3":650,"C3":36,"D3":8,"A4":"C","B4":820,"C4":48,"D4":7,"A5":"D","B5":375,"C5":18,"D5":5}, [
      ["A nominal total","=B2*C2",10320],
      ["B positive present value of month end rents","=PV(D3/1200,C3,-B3)",20742.673582],
      ["C positive present value of month start rents","=PV(D4/1200,C4,-B4,0,1)",34443.118116],
      ["D nominal less present value of month end rents","=B5*C5-PV(D5/1200,C5,-B5)",259.92504891],
      ["A present cost with 900 upfront plus month end rents","=900+PV(D2/1200,C2,-B2)",10602.032475],
      ["B positive present value of first twelve month end rents","=PV(D3/1200,12,-B3)",7472.2581708,"=PV(D4/1200,12,-B3)"],
    ]);

  addWorld(69, "Investment Committee", "Compare project values.", ["SUM","NPV","IF","Fix the Error"],
    {"A1":"Year","B1":"Solar","C1":"Wind","A2":0,"B2":-900,"C2":-1100,"A3":1,"B3":320,"C3":450,"A4":2,"B4":390,"C4":480,"A5":3,"B5":560,"C5":540}, [
      ["Solar undiscounted net","=SUM(B2:B5)",370],
      ["Wind future receipts discounted at 8%","=NPV(0.08,C3:C5)",1256.8587106],
      ["Solar net present value at 10%","=B2+NPV(0.1,B3:B5)",133.959429],
      ["Wind net present value at 12%","=C2+NPV(0.12,C3:C5)",68.800109329],
      ["Higher net present value at 9% Solar or Wind","=IF(B2+NPV(0.09,B3:B5)>C2+NPV(0.09,C3:C5),\"Solar\",\"Wind\")","Solar"],
      ["Solar net present value lost moving from 5% to 8%","=NPV(0.05,B3:B5)-NPV(0.08,B3:B5)",67.047965353,"=NPV(0.05,B3:B4)-NPV(0.08,B3:B5)"],
    ]);

  addWorld(70, "Capital Budget", "Estimate returns.", ["IRR","NPV","IF","Fix the Error"],
    {"A1":"Year","B1":"Alpha","C1":"Beta","A2":0,"B2":-1500,"C2":-1280,"A3":1,"B3":680,"C3":540,"A4":2,"B4":730,"C4":620,"A5":3,"B5":650,"C5":780}, [
      ["Alpha annual internal return as decimal","=IRR(B2:B5)",0.17839023361],
      ["Beta annual internal return as decimal","=IRR(C2:C5)",0.22417648762],
      ["Beta return less 10% hurdle","=IRR(C2:C5)-0.1",0.12417648762],
      ["Alpha net present value at Beta return","=B2+NPV(IRR(C2:C5),B3:B5)",-103.09760696],
      ["Higher return project Alpha or Beta","=IF(IRR(B2:B5)>IRR(C2:C5),\"Alpha\",\"Beta\")","Beta"],
      ["Beta receipts discounted at Alpha return","=NPV(IRR(B2:B5),C3:C5)",1381.4242967,"=NPV(IRR(B2:B4),C3:C5)"],
    ]);

  addWorld(71, "Commission Rules", "Combine thresholds and caps.", ["MIN","MAX","IF","SUMIF","SUMIFS","Fix the Error"],
    {"A1":"Rep","B1":"Region","C1":"Sales","D1":"Goal","A2":"A","B2":"East","C2":1300,"D2":1000,"A3":"B","B3":"West","C3":940,"D3":1100,"A4":"C","B4":"East","C4":2400,"D4":1750,"A5":"D","B5":"West","C5":1860,"D5":1400}, [
      ["A commission 8% of excess capped at 40","=MIN(40,MAX(0,C2-D2)*0.08)",24],
      ["B commission 3% below goal else 5%","=C3*IF(C3<D3,0.03,0.05)",28.2],
      ["East combined excess over combined goals","=SUMIF(B2:B5,\"East\",C2:C5)-SUMIF(B2:B5,\"East\",D2:D5)",950],
      ["C earns 4% to goal and 9% above","=MIN(C4,D4)*0.04+MAX(0,C4-D4)*0.09",128.5],
      ["West 6% on sales from deals over 1200 capped at 100","=MIN(100,SUMIFS(C2:C5,B2:B5,\"West\",C2:C5,\">1200\")*0.06)",100],
      ["D pays 7% at 125% of goal else 4% capped at 140","=MIN(140,C5*IF(C5>=1.25*D5,0.07,0.04))",130.2,"=MIN(140,C4*IF(C5>=1.25*D5,0.07,0.04))"],
    ]);

  addWorld(72, "Risk Bands", "Classify overdue balances.", ["IF","AND","SUMIFS","SUMIF","SUM","Fix the Error"],
    {"A1":"Account","B1":"Days","C1":"Balance","A2":"A","B2":12,"C2":810,"A3":"B","B3":65,"C3":2200,"A4":"C","B4":37,"C4":1600,"A5":"D","B5":98,"C5":4350}, [
      ["A reserve 2% through 30 days else 8%","=C2*IF(B2<=30,0.02,0.08)",16.2],
      ["B high risk if over 60 days and above 2000","=AND(B3>60,C3>2000)",true],
      ["C risk High over 60 days Medium over 30 else Low","=IF(B4>60,\"High\",IF(B4>30,\"Medium\",\"Low\"))","Medium"],
      ["Balance over 30 through 90 days","=SUMIFS(C2:C5,B2:B5,\">30\",B2:B5,\"<=90\")",3800],
      ["Share of balance above 60 days","=SUMIF(B2:B5,\">60\",C2:C5)/SUM(C2:C5)",0.73102678571],
      ["D reserve 25% over 90 days else 10% capped at 1000","=MIN(1000,C5*IF(B5>90,0.25,0.1))",1000,"=MIN(1000,C4*IF(B5>90,0.25,0.1))"],
    ]);

  addWorld(73, "Stock Alerts", "Calculate reorder quantities.", ["MAX","ROUNDDOWN","ROUNDUP","SUMPRODUCT","SUM","Fix the Error"],
    {"A1":"SKU","B1":"Stock","C1":"Daily","D1":"Lead","A2":"A","B2":42,"C2":9,"D2":7,"A3":"B","B3":90,"C3":16,"D3":4,"A4":"C","B4":64,"C4":13,"D4":6,"A5":"D","B5":27,"C5":6,"D5":8}, [
      ["A shortage during lead time floored at zero","=MAX(0,C2*D2-B2)",21],
      ["B full days covered","=ROUNDDOWN(B3/C3,0)",5],
      ["C order with two safety days floored at zero","=MAX(0,(D4+2)*C4-B4)",40],
      ["D packs of 12 to cover lead time shortage","=ROUNDUP(MAX(0,C5*D5-B5)/12,0)",2],
      ["Combined lead demand less total stock","=SUMPRODUCT(C2:C5,D2:D5)-SUM(B2:B5)",30],
      ["A whole units needed for lead time at mean daily demand across SKUs net of A stock","=ROUNDUP(MAX(0,AVERAGE(C2:C5)*D2-B2),0)",35,"=ROUNDUP(MAX(0,AVERAGE(C2:C4)*D2-B2),0)"],
    ]);

  addWorld(74, "Staff Scheduling", "Check overlapping shifts.", ["MAX","MIN","SUMPRODUCT","COUNTIFS","Fix the Error"],
    {"A1":"Staff","B1":"Start","C1":"End","D1":"Rate","A2":"A","B2":7,"C2":15,"D2":18,"A3":"B","B3":10,"C3":18,"D3":21,"A4":"C","B4":14,"C4":22,"D4":24,"A5":"D","B5":16,"C5":23,"D5":26}, [
      ["A and B overlapping hours","=MAX(0,MIN(C2,C3)-MAX(B2,B3))",5],
      ["A and D overlap floored at zero","=MAX(0,MIN(C2,C5)-MAX(B2,B5))",0],
      ["B and C shared hours cost for both","=MAX(0,MIN(C3,C4)-MAX(B3,B4))*(D3+D4)",180],
      ["Total payroll for all shifts","=SUMPRODUCT(C2:C5,D2:D5)-SUMPRODUCT(B2:B5,D2:D5)",686],
      ["Staff working at 15 excluding end time","=COUNTIFS(B2:B5,\"<=15\",C2:C5,\">15\")",2],
      ["C and D joint hours after 18","=MAX(0,MIN(C4,C5)-MAX(18,B4,B5))",4,"=MAX(0,MIN(C5,C5)-MAX(18,B4,B5))"],
    ]);

  addWorld(75, "Rebate Audit", "Apply account-specific tiers.", ["VLOOKUP","MIN","SUM","Fix the Error"],
    {"A1":"Minimum","B1":"RatePct","C1":"Order","A2":0,"B2":1,"C2":860,"A3":500,"B3":3,"C3":350,"A4":1000,"B4":5,"C4":1340,"A5":2000,"B5":8,"C5":2375}, [
      ["C2 rate in percentage points by minimum","=VLOOKUP(C2,A2:B5,2,1)",3],
      ["C3 rebate amount","=C3*VLOOKUP(C3,A2:B5,2,1)/100",3.5],
      ["C4 net after rebate","=C4*(1-VLOOKUP(C4,A2:B5,2,1)/100)",1273],
      ["C5 rebate capped at 150","=MIN(150,C5*VLOOKUP(C5,A2:B5,2,1)/100)",150],
      ["Combined C2 and C3 rebate treating as one order","=SUM(C2:C3)*VLOOKUP(SUM(C2:C3),A2:B5,2,1)/100",60.5],
      ["C4 rebate after 400 return","=(C4-400)*VLOOKUP(C4-400,A2:B5,2,1)/100",28.2,"=(C5-400)*VLOOKUP(C4-400,A2:B5,2,1)/100"],
    ]);

  addWorld(76, "Address Parser", "Recover missing delimiters.", ["LEFT","FIND","RIGHT","LEN","IFERROR","Fix the Error"],
    {"A1":"Address","A2":"12 Oak,Delhi","A3":"8 Pine,Goa","A4":"14 Elm","A5":"33 Hill,Pune"}, [
      ["Street before comma in A2","=LEFT(A2,FIND(\",\",A2)-1)","12 Oak"],
      ["City after comma in A3","=RIGHT(A3,LEN(A3)-FIND(\",\",A3))","Goa"],
      ["City for A4 or Unknown if missing","=IFERROR(RIGHT(A4,LEN(A4)-FIND(\",\",A4)),\"Unknown\")","Unknown"],
      ["House number in A5 as number","=VALUE(LEFT(A5,FIND(\" \",A5)-1))",33],
      ["Street name only without house number or city in A2","=MID(A2,FIND(\" \",A2)+1,FIND(\",\",A2)-FIND(\" \",A2)-1)","Oak"],
      ["Uppercase city for A5 or Unknown","=IFERROR(UPPER(RIGHT(A5,LEN(A5)-FIND(\",\",A5))),\"Unknown\")","PUNE","=IFERROR(UPPER(RIGHT(A4,LEN(A5)-FIND(\",\",A5))),\"Unknown\")"],
    ]);

  addWorld(77, "Contract Renewal", "Compare tiered renewal costs.", ["MONTH","EDATE","DATE","YEAR","MIN","Fix the Error"],
    {"A1":"Plan","B1":"Monthly","C1":"RisePct","D1":"Months","A2":"Basic","B2":29,"C2":5,"D2":6,"A3":"Team","B3":85,"C3":8,"D3":12,"A4":"Pro","B4":140,"C4":4,"D4":18,"A5":"Elite","B5":210,"C5":3,"D5":24}, [
      ["Team new monthly price","=B3*(1+C3/100)",91.8],
      ["Pro total renewed cost after rise","=B4*(1+C4/100)*D4",2620.8],
      ["Basic renewal month starting October 2027","=MONTH(EDATE(DATE(2027,10,1),D2))",4],
      ["Elite renewal year starting June 2027","=YEAR(EDATE(DATE(2027,6,1),D5))",2029],
      ["Team increase over full term capped at 70","=MIN(70,B3*C3*D3/100)",70],
      ["Pro renewed monthly price by plan name","=VLOOKUP(\"Pro\",A2:D5,2,0)*(1+VLOOKUP(\"Pro\",A2:D5,3,0)/100)",145.6,"=VLOOKUP(\"Pro\",A2:D5,2,1)*(1+VLOOKUP(\"Pro\",A2:D5,3,0)/100)"],
    ]);

  addWorld(78, "Tax Brackets", "Calculate progressive deductions.", ["MAX","MIN","Fix the Error"],
    {"A1":"Worker","B1":"Income","A2":"A","B2":850,"A3":"B","B3":1540,"A4":"C","B4":2860,"A5":"D","B5":4300}, [
      ["A taxable amount above 1000 floored at zero","=MAX(0,B2-1000)",0],
      ["B tax 10% above 1000","=MAX(0,B3-1000)*0.1",54],
      ["C dollars in band from 1000 to 2500","=MAX(0,MIN(B4,2500)-1000)",1500],
      ["D tax 10% from 1000 to 2500 and 20% above","=MAX(0,MIN(B5,2500)-1000)*0.1+MAX(0,B5-2500)*0.2",510],
      ["C effective tax fraction at 10% from 1000 to 2500 and 20% above","=(MAX(0,MIN(B4,2500)-1000)*0.1+MAX(0,B4-2500)*0.2)/B4",0.077622377622],
      ["D take home if first 1000 exempt and rest taxed at 15%","=B5-MAX(0,B5-1000)*0.15",3805,"=B4-MAX(0,B5-1000)*0.15"],
    ]);

  addWorld(79, "Basket Value", "Multiply quantities by rates.", ["SUMPRODUCT","SUM","ROUND","Fix the Error"],
    {"A1":"Item","B1":"Qty","C1":"Price","D1":"OffPct","A2":"Tea","B2":9,"C2":18,"D2":5,"A3":"Jam","B3":6,"C3":24,"D3":10,"A4":"Milk","B4":14,"C4":7,"D4":0,"A5":"Cake","B5":3,"C5":49,"D5":15}, [
      ["Gross basket","=SUMPRODUCT(B2:B5,C2:C5)",551],
      ["Discount amount","=SUMPRODUCT(B2:B5,C2:C5,D2:D5)/100",44.55],
      ["Net basket","=SUMPRODUCT(B2:B5,C2:C5)-SUMPRODUCT(B2:B5,C2:C5,D2:D5)/100",506.45],
      ["Net weighted unit price","=(SUMPRODUCT(B2:B5,C2:C5)-SUMPRODUCT(B2:B5,C2:C5,D2:D5)/100)/SUM(B2:B5)",15.8265625],
      ["Net total after 7% tax to cents","=ROUND((SUMPRODUCT(B2:B5,C2:C5)-SUMPRODUCT(B2:B5,C2:C5,D2:D5)/100)*1.07,2)",541.9],
      ["Gross share from last two items","=SUMPRODUCT(B4:B5,C4:C5)/SUMPRODUCT(B2:B5,C2:C5)",0.444646098,"=SUMPRODUCT(B4:B4,C4:C5)/SUMPRODUCT(B2:B5,C2:C5)"],
    ]);

  addWorld(80, "Weighted Grades", "Normalize uneven weights.", ["SUMPRODUCT","SUM","AVERAGE","Fix the Error"],
    {"A1":"Task","B1":"Score","C1":"Weight","A2":"Lab","B2":88,"C2":3,"A3":"Essay","B3":73,"C3":2,"A4":"Quiz","B4":94,"C4":1,"A5":"Final","B5":81,"C5":5}, [
      ["Weighted points","=SUMPRODUCT(B2:B5,C2:C5)",909],
      ["Normalized grade","=SUMPRODUCT(B2:B5,C2:C5)/SUM(C2:C5)",82.636363636],
      ["Grade without final","=SUMPRODUCT(B2:B4,C2:C4)/SUM(C2:C4)",84],
      ["Final score needed for weighted 85","=(85*SUM(C2:C5)-SUMPRODUCT(B2:B4,C2:C4))/C5",86.2],
      ["Grade doubling lab weight","=(SUMPRODUCT(B2:B5,C2:C5)+B2*C2)/(SUM(C2:C5)+C2)",83.785714286],
      ["Weighted grade minus unweighted","=SUMPRODUCT(B2:B5,C2:C5)/SUM(C2:C5)-AVERAGE(B2:B5)",-1.3636363636,"=SUMPRODUCT(B2:B4,C2:C5)/SUM(C2:C5)-AVERAGE(B2:B5)"],
    ]);

  addWorld(81, "Portfolio Exposure", "Weight sector holdings.", ["SUMIF","SUM","SUMPRODUCT","Fix the Error"],
    {"A1":"Sector","B1":"Value","C1":"ReturnPct","A2":"Tech","B2":4500,"C2":8,"A3":"Energy","B3":2600,"C3":-3,"A4":"Tech","B4":3200,"C4":6,"A5":"Retail","B5":1700,"C5":4}, [
      ["Tech value fraction","=SUMIF(A2:A5,\"Tech\",B2:B5)/SUM(B2:B5)",0.64166666667],
      ["Portfolio gain","=SUMPRODUCT(B2:B5,C2:C5)/100",542],
      ["Weighted return in percentage points","=SUMPRODUCT(B2:B5,C2:C5)/SUM(B2:B5)",4.5166666667],
      ["Value after returns","=SUM(B2:B5)+SUMPRODUCT(B2:B5,C2:C5)/100",12542],
      ["Tech gain only","=(B2*C2+B4*C4)/100",552],
      ["Non-tech value fraction","=1-SUMIF(A2:A5,\"Tech\",B2:B5)/SUM(B2:B5)",0.35833333333,"=1-SUMIF(A2:A4,\"Tech\",B2:B5)/SUM(B2:B5)"],
    ]);

  addWorld(82, "Demand Forecast", "Blend recent periods.", ["SUMPRODUCT","SUM","ROUNDUP","ABS","Fix the Error"],
    {"A1":"Period","B1":"Demand","C1":"Weight","A2":"Jan","B2":320,"C2":1,"A3":"Feb","B3":360,"C3":2,"A4":"Mar","B4":310,"C4":3,"A5":"Apr","B5":425,"C5":4}, [
      ["Weighted forecast","=SUMPRODUCT(B2:B5,C2:C5)/SUM(C2:C5)",367],
      ["Last three month weighted forecast","=SUMPRODUCT(B3:B5,C3:C5)/SUM(C3:C5)",372.22222222],
      ["Whole units rounded up with 12% buffer","=ROUNDUP(SUMPRODUCT(B2:B5,C2:C5)/SUM(C2:C5)*1.12,0)",412],
      ["Absolute April error using weighted first three","=ABS(B5-SUMPRODUCT(B2:B4,C2:C4)/SUM(C2:C4))",96.666666667],
      ["Cartons of 24 for weighted forecast rounded up","=ROUNDUP(SUMPRODUCT(B2:B5,C2:C5)/SUM(C2:C5)/24,0)",16],
      ["Weighted forecast minus April actual","=SUMPRODUCT(B2:B5,C2:C5)/SUM(C2:C5)-B5",-58,"=SUMPRODUCT(B2:B4,C2:C5)/SUM(C2:C5)-B5"],
    ]);

  addWorld(83, "Top Accounts", "Calculate top-three share.", ["MAX","SUM","INDEX","MATCH","LARGE","Fix the Error"],
    {"A1":"Client","B1":"Revenue","A2":"Fox","B2":1450,"A3":"Ash","B3":3700,"A4":"Lake","B4":2850,"A5":"Elm","B5":4900}, [
      ["Largest client share","=MAX(B2:B5)/SUM(B2:B5)",0.37984496124],
      ["Second client by revenue","=INDEX(A2:A5,MATCH(LARGE(B2:B5,2),B2:B5,0))","Ash"],
      ["Top three revenue","=SUM(B2:B5)-MIN(B2:B5)",11450],
      ["Top two share","=(LARGE(B2:B5,1)+LARGE(B2:B5,2))/SUM(B2:B5)",0.66666666667],
      ["Largest share after losing smallest","=MAX(B2:B5)/(SUM(B2:B5)-MIN(B2:B5))",0.42794759825],
      ["Top three average","=(SUM(B2:B5)-MIN(B2:B5))/3",3816.6666667,"=(SUM(B2:B4)-MIN(B2:B5))/3"],
    ]);

  addWorld(84, "Supplier Ranking", "Combine cost and quality scores.", ["SUMPRODUCT","SUM","INDEX","MATCH","MAX","Fix the Error"],
    {"A1":"Vendor","B1":"CostScore","C1":"Quality","D1":"Speed","A2":"A","B2":76,"C2":92,"D2":80,"A3":"B","B3":89,"C3":77,"D3":86,"A4":"C","B4":95,"C4":85,"D4":71,"A5":"Weight","B5":2,"C5":5,"D5":3}, [
      ["A normalized score","=SUMPRODUCT(B2:D2,B5:D5)/SUM(B5:D5)",85.2],
      ["Highest quality vendor","=INDEX(A2:A4,MATCH(MAX(C2:C4),C2:C4,0))","A"],
      ["B weighted points minus C weighted points","=SUMPRODUCT(B3:D3,B5:D5)-SUMPRODUCT(B4:D4,B5:D5)",-7],
      ["C normalized score excluding speed","=SUMPRODUCT(B4:C4,B5:C5)/SUM(B5:C5)",87.857142857],
      ["Higher weighted points A or B","=IF(SUMPRODUCT(B2:D2,B5:D5)>SUMPRODUCT(B3:D3,B5:D5),\"A\",\"B\")","A"],
      ["B score with speed weight doubled","=(SUMPRODUCT(B3:D3,B5:D5)+D3*D5)/(SUM(B5:D5)+D5)",83,"=(SUMPRODUCT(B3:D3,B4:D5)+D3*D5)/(SUM(B5:D5)+D5)"],
    ]);

  addWorld(85, "Scenario Model", "Compare weighted outcomes.", ["SUMPRODUCT","SUMIF","SUM","Fix the Error"],
    {"A1":"Case","B1":"OddsPct","C1":"Net","A2":"Slump","B2":15,"C2":-600,"A3":"Soft","B3":25,"C3":-120,"A4":"Base","B4":40,"C4":480,"A5":"Boom","B5":20,"C5":920}, [
      ["Expected net","=SUMPRODUCT(B2:B5,C2:C5)/100",256],
      ["Probability of loss as fraction","=SUMIF(C2:C5,\"<0\",B2:B5)/100",0.4],
      ["Conditional mean among profitable outcomes","=SUMPRODUCT(B4:B5,C4:C5)/SUM(B4:B5)",626.66666667],
      ["Expected net excluding boom normalized","=SUMPRODUCT(B2:B4,C2:C4)/SUM(B2:B4)",90],
      ["Expected net if ten probability points move from base to slump","=SUMPRODUCT(B2:B5,C2:C5)/100+0.1*(C2-C4)",148],
      ["Expected downside as positive amount","=-SUMPRODUCT(B2:B3,C2:C3)/100",120,"=-SUMPRODUCT(B3:B3,C2:C3)/100"],
    ]);

  addWorld(86, "Retention", "Measure repeat purchases.", ["COUNTIF","COUNT","COUNTIFS","SUMIF","SUM","Fix the Error"],
    {"A1":"Cohort","B1":"Orders","C1":"Spend","A2":"May","B2":3,"C2":490,"A3":"June","B3":1,"C3":140,"A4":"May","B4":1,"C4":190,"A5":"June","B5":4,"C5":820}, [
      ["Repeat customer fraction for more than one order","=COUNTIF(B2:B5,\">1\")/COUNT(B2:B5)",0.5],
      ["May repeat fraction","=COUNTIFS(A2:A5,\"May\",B2:B5,\">1\")/COUNTIF(A2:A5,\"May\")",0.5],
      ["Spend share from repeat customers","=SUMIF(B2:B5,\">1\",C2:C5)/SUM(C2:C5)",0.7987804878],
      ["June repeat spend per repeat order","=SUMIFS(C2:C5,A2:A5,\"June\",B2:B5,\">1\")/SUMIFS(B2:B5,A2:A5,\"June\",B2:B5,\">1\")",205],
      ["July repeat fraction or zero if absent","=IFERROR(COUNTIFS(A2:A5,\"July\",B2:B5,\">1\")/COUNTIF(A2:A5,\"July\"),0)",0],
      ["Orders after each first order as fraction of all orders","=(SUM(B2:B5)-COUNT(B2:B5))/SUM(B2:B5)",0.55555555556,"=(SUM(B2:B4)-COUNT(B2:B5))/SUM(B2:B5)"],
    ]);

  addWorld(87, "Seasonality", "Compare matching monthly periods.", ["SUMIFS","SUMIF","MONTH","EDATE","DATE","Fix the Error"],
    {"A1":"Year","B1":"Month","C1":"Sales","A2":2025,"B2":11,"C2":890,"A3":2025,"B3":12,"C3":1540,"A4":2026,"B4":11,"C4":1120,"A5":2026,"B5":12,"C5":1810}, [
      ["November annual change","=SUMIFS(C2:C5,A2:A5,2026,B2:B5,11)-SUMIFS(C2:C5,A2:A5,2025,B2:B5,11)",230],
      ["December annual growth fraction","=C5/C3-1",0.17532467532],
      ["Combined annual growth fraction","=SUMIF(A2:A5,2026,C2:C5)/SUMIF(A2:A5,2025,C2:C5)-1",0.20576131687],
      ["December share in 2026","=SUMIFS(C2:C5,A2:A5,2026,B2:B5,12)/SUMIF(A2:A5,2026,C2:C5)",0.61774744027],
      ["Month number three months after last entry","=MONTH(EDATE(DATE(A5,B5,1),3))",3],
      ["2026 December lift over November less same lift in 2025","=(C5-C4)-(C3-C2)",40,"=(C4-C4)-(C3-C2)"],
    ]);

  addWorld(88, "Inventory Turnover", "Estimate days of stock.", ["AVERAGE","SUM","Fix the Error"],
    {"A1":"SKU","B1":"Open","C1":"Close","D1":"COGS","A2":"P","B2":520,"C2":430,"D2":4800,"A3":"Q","B3":960,"C3":810,"D3":6750,"A4":"R","B4":420,"C4":560,"D4":3510,"A5":"S","B5":380,"C5":290,"D5":4200}, [
      ["P turnover on mean stock","=D2/AVERAGE(B2:C2)",10.105263158],
      ["Q days on mean stock using 365 days","=365*AVERAGE(B3:C3)/D3",47.855555556],
      ["R stock growth fraction","=C4/B4-1",0.33333333333],
      ["Total turnover on average combined inventory","=SUM(D2:D5)/AVERAGE(SUM(B2:B5),SUM(C2:C5))",8.8146453089],
      ["Total days on combined average stock using 365 days","=365*AVERAGE(SUM(B2:B5),SUM(C2:C5))/SUM(D2:D5)",41.408359294],
      ["S mean stock needed for turnover 10 less current mean","=D5/10-AVERAGE(B5:C5)",85,"=D4/10-AVERAGE(B5:C5)"],
    ]);

  addWorld(89, "Profit Bridge", "Separate price and volume effects.", ["SUMPRODUCT","Fix the Error"],
    {"A1":"Item","B1":"OldQty","C1":"NewQty","D1":"OldPrice","E1":"NewPrice","A2":"A","B2":56,"C2":63,"D2":12,"E2":14,"A3":"B","B3":72,"C3":68,"D3":25,"E3":22,"A4":"C","B4":39,"C4":48,"D4":18,"E4":20,"A5":"D","B5":91,"C5":103,"D5":9,"E5":11}, [
      ["Old revenue","=SUMPRODUCT(B2:B5,D2:D5)",3993],
      ["New revenue","=SUMPRODUCT(C2:C5,E2:E5)",4471],
      ["Volume impact at old prices","=SUMPRODUCT(C2:C5,D2:D5)-SUMPRODUCT(B2:B5,D2:D5)",254],
      ["Price impact at new volumes","=SUMPRODUCT(C2:C5,E2:E5)-SUMPRODUCT(C2:C5,D2:D5)",224],
      ["Revenue growth fraction","=SUMPRODUCT(C2:C5,E2:E5)/SUMPRODUCT(B2:B5,D2:D5)-1",0.11970949161],
      ["Price impact at old volumes","=SUMPRODUCT(B2:B5,E2:E5)-SUMPRODUCT(B2:B5,D2:D5)",156,"=SUMPRODUCT(B2:B4,E2:E5)-SUMPRODUCT(B2:B5,D2:D5)"],
    ]);

  addWorld(90, "Channel Mix", "Explain blended margins.", ["SUM","SUMIF","Fix the Error"],
    {"A1":"Channel","B1":"Sales","C1":"Cost","A2":"Web","B2":830,"C2":610,"A3":"Store","B3":1240,"C3":930,"A4":"Web","B4":790,"C4":420,"A5":"Agent","B5":640,"C5":550}, [
      ["Blended profit fraction","=1-SUM(C2:C5)/SUM(B2:B5)",0.28285714286],
      ["Web margin fraction","=1-SUMIF(A2:A5,\"Web\",C2:C5)/SUMIF(A2:A5,\"Web\",B2:B5)",0.36419753086],
      ["Agent profit share","=(B5-C5)/(SUM(B2:B5)-SUM(C2:C5))",0.090909090909],
      ["Margin without agent","=1-SUM(C2:C4)/SUM(B2:B4)",0.31468531469],
      ["Margin if web costs rise 15%","=1-(SUM(C2:C5)+0.15*SUMIF(A2:A5,\"Web\",C2:C5))/SUM(B2:B5)",0.23871428571],
      ["Store margin minus blended margin","=SUM(C2:C5)/SUM(B2:B5)-C3/B3",-0.032857142857,"=SUM(C2:C4)/SUM(B2:B5)-C3/B3"],
    ]);

  addWorld(91, "Retail Network", "Reconcile branch returns.", ["SUMIF","SUM","MAX","INDEX","MATCH","Fix the Error"],
    {"A1":"Branch","B1":"Sales","C1":"Returns","D1":"Target","A2":"North","B2":3200,"C2":160,"D2":2950,"A3":"East","B3":2800,"C3":350,"D3":2620,"A4":"North","B4":1900,"C4":180,"D4":1800,"A5":"West","B5":4100,"C5":290,"D5":3700}, [
      ["North net receipts","=SUMIF(A2:A5,\"North\",B2:B5)-SUMIF(A2:A5,\"North\",C2:C5)",4760],
      ["Network return fraction","=SUM(C2:C5)/SUM(B2:B5)",0.081666666667],
      ["East net shortfall against target floored at zero","=MAX(0,D3-B3+C3)",170],
      ["Branch with highest returns by amount","=INDEX(A2:A5,MATCH(MAX(C2:C5),C2:C5,0))","East"],
      ["North combined net attainment as fraction of target","=(SUMIF(A2:A5,\"North\",B2:B5)-SUMIF(A2:A5,\"North\",C2:C5))/SUMIF(A2:A5,\"North\",D2:D5)",1.0021052632],
      ["West net bonus 8% of positive excess above target","=MAX(0,B5-C5-D5)*0.08",8.8,"=MAX(0,B4-C5-D5)*0.08"],
    ]);

  addWorld(92, "Bank Operations", "Detect duplicate transactions.", ["COUNTIF","COUNTIFS","SUMIF","SUM","Fix the Error"],
    {"A1":"Account","B1":"Day","C1":"Amount","D1":"Ref","A2":"A","B2":12,"C2":730,"D2":"X1","A3":"B","B3":12,"C3":730,"D3":"X2","A4":"A","B4":12,"C4":730,"D4":"X1","A5":"A","B5":13,"C5":520,"D5":"X3"}, [
      ["Rows matching first reference","=COUNTIF(D2:D5,D2)",2],
      ["Rows matching first account day and amount","=COUNTIFS(A2:A5,A2,B2:B5,B2,C2:C5,C2)",2],
      ["Row 4 repeats an earlier reference","=COUNTIF(D2:D3,D4)>0",true],
      ["Account A net removing extra X1 postings","=SUMIF(A2:A5,\"A\",C2:C5)-(COUNTIF(D2:D5,\"X1\")-1)*C2",1250],
      ["Day 12 total counting X1 once","=SUMIF(B2:B5,12,C2:C5)-(COUNTIF(D2:D5,\"X1\")-1)*C2",1460],
      ["Excess X1 amount as share of posted total","=(COUNTIF(D2:D5,\"X1\")-1)*C2/SUM(C2:C5)",0.26937269373,"=(COUNTIF(D3:D5,\"X1\")-1)*C2/SUM(C2:C5)"],
    ]);

  addWorld(93, "Payroll Audit", "Recompute capped overtime.", ["MIN","MAX","Fix the Error"],
    {"A1":"Staff","B1":"Hours","C1":"Rate","D1":"Paid","A2":"Ali","B2":44,"C2":23,"D2":1012,"A3":"Bea","B3":39,"C3":26,"D3":1014,"A4":"Cal","B4":53,"C4":32,"D4":1824,"A5":"Dan","B5":48,"C5":29,"D5":1500}, [
      ["Ali base pay capped at 40 hours","=MIN(B2,40)*C2",920],
      ["Bea overtime pay beyond 40 at time and a half","=MAX(0,B3-40)*1.5*C3",0],
      ["Cal gross with first 40 regular and at most 10 overtime hours at 1.5 times","=MIN(B4,40)*C4+MIN(10,MAX(0,B4-40))*C4*1.5",1760],
      ["Dan amount owed less paid with time and a half above 40","=MIN(40,B5)*C5+MAX(0,B5-40)*1.5*C5-D5",8],
      ["Cost of half rate premium on all hours over 40 using no cap","=0.5*((B2-40)*C2+MAX(0,B3-40)*C3+(B4-40)*C4+(B5-40)*C5)",370],
      ["Ali underpayment at time and a half beyond 40 as fraction of correct gross","=1-D2/(MIN(40,B2)*C2+MAX(0,B2-40)*1.5*C2)",0.04347826087,"=1-D3/(MIN(40,B2)*C2+MAX(0,B2-40)*1.5*C2)"],
    ]);

  addWorld(94, "Warehouse Control", "Allocate constrained stock.", ["SUMIF","MIN","MAX","ROUNDUP","SUM","Fix the Error"],
    {"A1":"Order","B1":"Rank","C1":"Need","D1":"Pool","A2":"A","B2":2,"C2":85,"D2":210,"A3":"B","B3":1,"C3":76,"D3":210,"A4":"C","B4":4,"C4":60,"D4":210,"A5":"D","B5":3,"C5":92,"D5":210}, [
      ["Demand ahead of A with lower rank numbers first","=SUMIF(B2:B5,\"<\"&B2,C2:C5)",76],
      ["B allocation from one shared pool at rank one","=MIN(D3,C3)",76],
      ["D allocation after lower rank numbers served first","=MIN(C5,MAX(0,D5-SUMIF(B2:B5,\"<\"&B5,C2:C5)))",49],
      ["C shortage after lower rank numbers served first","=C4-MIN(C4,MAX(0,D4-SUMIF(B2:B5,\"<\"&B4,C2:C5)))",60],
      ["Shared pool increase needed for 95% of total demand rounded up","=ROUNDUP(MAX(0,0.95*SUM(C2:C5)-D2),0)",88],
      ["Fraction of D filled after ranks 1 and 2","=MIN(C5,MAX(0,D5-SUMIF(B2:B5,\"<3\",C2:C5)))/C5",0.53260869565,"=MIN(#REF!,MAX(0,D5-SUMIF(B2:B5,\"<3\",C2:C5)))/C5"],
    ]);

  addWorld(95, "Online Marketplace", "Calculate net settlement.", ["SUMIF","SUMPRODUCT","ROUND","SUM","Fix the Error"],
    {"A1":"Shop","B1":"Gross","C1":"Refund","D1":"FeePct","A2":"X","B2":1050,"C2":85,"D2":6,"A3":"Y","B3":830,"C3":45,"D3":9,"A4":"X","B4":640,"C4":120,"D4":6,"A5":"Z","B5":1270,"C5":110,"D5":7}, [
      ["X receipts after refunds","=SUMIF(A2:A5,\"X\",B2:B5)-SUMIF(A2:A5,\"X\",C2:C5)",1485],
      ["Network fees charged on post refund amounts","=(SUMPRODUCT(B2:B5,D2:D5)-SUMPRODUCT(C2:C5,D2:D5))/100",240.95],
      ["Y settlement after refund then fee to cents","=ROUND((B3-C3)*(1-D3/100),2)",714.35],
      ["Total payout after refunds and fees on remaining receipts","=SUM(B2:B5)-SUM(C2:C5)-(SUMPRODUCT(B2:B5,D2:D5)-SUMPRODUCT(C2:C5,D2:D5))/100",3189.05],
      ["Effective fee fraction on post refund receipts","=(SUMPRODUCT(B2:B5,D2:D5)-SUMPRODUCT(C2:C5,D2:D5))/(100*(SUM(B2:B5)-SUM(C2:C5)))",0.070247813411],
      ["Excess fees if charged on gross instead","=SUMPRODUCT(C2:C5,D2:D5)/100",24.05,"=SUMPRODUCT(C2:C4,D2:D5)/100"],
    ]);

  addWorld(96, "Airline Revenue", "Estimate yield per seat.", ["SUM","SUMPRODUCT","Fix the Error"],
    {"A1":"Route","B1":"Seats","C1":"Sold","D1":"Km","E1":"Fare","A2":"A","B2":160,"C2":137,"D2":820,"E2":120,"A3":"B","B3":220,"C3":186,"D3":1390,"E3":208,"A4":"C","B4":185,"C4":163,"D4":970,"E4":172,"A5":"D","B5":145,"C5":128,"D5":640,"E5":105}, [
      ["Network seat occupancy fraction","=SUM(C2:C5)/SUM(B2:B5)",0.86478873239],
      ["Passenger kilometres","=SUMPRODUCT(C2:C5,D2:D5)",610910],
      ["Ticket revenue per passenger kilometre","=SUMPRODUCT(C2:C5,E2:E5)/SUMPRODUCT(C2:C5,D2:D5)",0.1581313123],
      ["Revenue per available seat kilometre","=SUMPRODUCT(C2:C5,E2:E5)/SUMPRODUCT(B2:B5,D2:D5)",0.13620585125],
      ["Extra revenue selling all remaining seats at half fare","=(SUMPRODUCT(B2:B5,E2:E5)-SUMPRODUCT(C2:C5,E2:E5))/2",7700.5],
      ["Distance weighted occupied seat fraction","=SUMPRODUCT(C2:C5,D2:D5)/SUMPRODUCT(B2:B5,D2:D5)",0.86134649277,"=SUMPRODUCT(C2:C4,D2:D5)/SUMPRODUCT(B2:B5,D2:D5)"],
    ]);

  addWorld(97, "Hospital Operations", "Estimate bed occupancy.", ["SUMPRODUCT","SUM","ROUNDUP","MAX","Fix the Error"],
    {"A1":"Ward","B1":"Beds","C1":"UsedDays","D1":"Days","A2":"A","B2":35,"C2":879,"D2":30,"A3":"B","B3":42,"C3":1190,"D3":30,"A4":"C","B4":24,"C4":580,"D4":30,"A5":"D","B5":50,"C5":1410,"D5":30}, [
      ["Available bed days","=SUMPRODUCT(B2:B5,D2:D5)",4530],
      ["Overall occupancy fraction","=SUM(C2:C5)/SUMPRODUCT(B2:B5,D2:D5)",0.89602649007],
      ["B free bed days","=B3*D3-C3",70],
      ["C whole beds needed for at most 85% occupancy","=ROUNDUP(C4/(D4*0.85),0)",23],
      ["D additional beds needed for at most 90% occupancy floored at zero","=MAX(0,ROUNDUP(C5/(D5*0.9),0)-B5)",3],
      ["Network occupancy excluding ward A","=SUM(C3:C5)/SUMPRODUCT(B3:B5,D3:D5)",0.91379310345,"=SUM(C3:C4)/SUMPRODUCT(B3:B5,D3:D5)"],
    ]);

  addWorld(98, "Investment Review", "Compare discounted alternatives.", ["NPV","ABS","IRR","IF","MAX","Fix the Error"],
    {"A1":"Year","B1":"Port","C1":"Rail","D1":"Air","A2":0,"B2":-850,"C2":-940,"D2":-1200,"A3":1,"B3":390,"C3":350,"D3":420,"A4":2,"B4":370,"C4":440,"D4":560,"A5":3,"B5":410,"C5":530,"D5":650}, [
      ["Port net present value at 7%","=B2+NPV(0.07,B3:B5)",172.34044029],
      ["Rail discounted receipts divided by outlay at 9%","=NPV(0.09,C3:C5)/ABS(C2)",1.1709546371],
      ["Air return above 10% hurdle as decimal","=IRR(D2:D5)-0.1",0.057478043755],
      ["Higher net present value at 8% Port or Rail","=IF(B2+NPV(0.08,B3:B5)>C2+NPV(0.08,C3:C5),\"Port\",\"Rail\")","Rail"],
      ["Largest net present value across three projects at 11%","=MAX(B2+NPV(0.11,B3:B5),C2+NPV(0.11,C3:C5),D2+NPV(0.11,D3:D5))",119.96061803],
      ["Additional Air outlay possible before zero net present value at 9%","=D2+NPV(0.09,D3:D5)",158.58115919,"=D2+NPV(0.09,D3:D4)"],
    ]);

  addWorld(99, "Fraud Review", "Identify split invoices.", ["COUNTIFS","SUMIFS","AND","MAX","SUM","Fix the Error"],
    {"A1":"Vendor","B1":"Day","C1":"Invoice","D1":"Limit","A2":"Oak","B2":11,"C2":830,"D2":1000,"A3":"Ash","B3":11,"C3":770,"D3":1000,"A4":"Oak","B4":11,"C4":640,"D4":1000,"A5":"Oak","B5":12,"C5":960,"D5":1000}, [
      ["Same vendor same day count for first row","=COUNTIFS(A2:A5,A2,B2:B5,B2)",2],
      ["Oak day 11 total below-limit invoices","=SUMIFS(C2:C5,A2:A5,\"Oak\",B2:B5,11,C2:C5,\"<\"&D2)",1470],
      ["Flag first row if individually below limit but same vendor day total exceeds it","=AND(C2<D2,SUMIFS(C2:C5,A2:A5,A2,B2:B5,B2)>D2)",true],
      ["Amount above limit for row 4 vendor and day floored at zero","=MAX(0,SUMIFS(C2:C5,A2:A5,A4,B2:B5,B4)-D4)",470],
      ["Fraction of all invoice value in Oak day 11 group","=SUMIFS(C2:C5,A2:A5,\"Oak\",B2:B5,11)/SUM(C2:C5)",0.459375],
      ["Count earlier invoices matching row 4 vendor and day","=COUNTIFS(A2:A3,A4,B2:B3,B4)",1,"=COUNTIFS(A3:A3,A4,B2:B3,B4)"],
    ]);

  addWorld(100, "Excel Championship", "Reconcile sales costs and cash across a year.", ["SUM","INDEX","MATCH","MAX","IF","Fix the Error"],
    {"A1":"Quarter","B1":"Sales","C1":"Costs","D1":"Cash","E1":"Returns","A2":"Q1","B2":18400,"C2":13200,"D2":16000,"E2":550,"A3":"Q2","B3":21700,"C3":14900,"D3":20300,"E3":740,"A4":"Q3","B4":19800,"C4":15200,"D4":19200,"E4":910,"A5":"Q4","B5":26400,"C5":17100,"D5":23400,"E5":870}, [
      ["Annual net margin after returns as fraction of net sales","=1-SUM(C2:C5)/(SUM(B2:B5)-SUM(E2:E5))",0.27430013216],
      ["Quarter with most cash collected and returns below 900","=INDEX(A2:A5,MATCH(MAX(IF(E2<900,D2,0),IF(E3<900,D3,0),IF(E4<900,D4,0),IF(E5<900,D5,0)),D2:D5,0))","Q4"],
      ["Outstanding year end receivables if opening balance is 1200 and cash represents collections","=1200+SUM(B2:B5)-SUM(E2:E5)-SUM(D2:D5)",5530],
      ["Profit after returns for quarters with sales above annual quarterly mean","=SUMIF(B2:B5,\">\"&AVERAGE(B2:B5),B2:B5)-SUMIF(B2:B5,\">\"&AVERAGE(B2:B5),C2:C5)-SUMIF(B2:B5,\">\"&AVERAGE(B2:B5),E2:E5)",14490],
      ["Annual cash collected less costs as fraction of profit after returns or zero if undefined","=IFERROR((SUM(D2:D5)-SUM(C2:C5))/(SUM(B2:B5)-SUM(E2:E5)-SUM(C2:C5)),0)",0.81033727551],
      ["Second half margin after returns minus first half margin using net sales denominators","=SUM(C2:C3)/(SUM(B2:B3)-SUM(E2:E3))-SUM(C4:C5)/(SUM(B4:B5)-SUM(E4:E5))",-0.003109736637,"=SUM(C2:C3)/(SUM(B2:B3)-SUM(E2:E3))-SUM(C4:C4)/(SUM(B4:B5)-SUM(E4:E5))"],
    ]);
})();
