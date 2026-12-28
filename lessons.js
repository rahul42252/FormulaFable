// Standalone examples use columns H–J, never the live sheet or its answers.
(() => {
  const examples = {};
  const stock = [['Pear',4,2],['Plum',8,3],['Pear',6,5]];
  function add(key, formula, result, tip, rows=stock) {
    examples[key]={key,formula:'='+formula,result:String(result),tip,rows};
  }
  add('SUM','SUM(I8:I10)',18,'The colon includes both endpoints. Add 4, 8 and 6 to get the total.');
  add('AVERAGE','AVERAGE(I8:I10)',6,'Add the three numbers, then divide by how many numbers you used.');
  add('MAX','MAX(I8:I10)',8,'Compare every number in the range and keep the largest.');
  add('MIN','MIN(I8:I10)',4,'Scan the whole range for the smallest number.');
  add('Spread','MAX(I8:I10)-MIN(I8:I10)',4,'Subtract the smallest value from the largest. Here the gap is 8 − 4.');
  add('COUNT','COUNT(I8:I10)',2,'Count numbers only. The text in the middle does not count.',[['Mon',5],['Tue','Off'],['Wed',0]]);
  add('COUNTA','COUNTA(H8:H10)',3,'Count occupied cells, including text and repeated names.');
  add('Multiply','I8*J8',8,'Use the star to multiply two cells. Four items at two each cost eight.');
  add('Difference','I9-I8',4,'Put the ending value first, then subtract the starting value.');
  add('Divide','I8/J8',2,'Divide the total by the size of each group. Check that the divisor is not zero.');
  add('Change','(I10-I8)/I8',0.5,'Group the change in parentheses. Divide by the starting value for a relative change of 50%.');
  add('Compare','I8<=J8','FALSE','A comparison returns TRUE or FALSE. Four is neither less than nor equal to two.');
  add('Weights','I8*0.6+I9*0.4',5.6,'Multiply each score by its share before adding. Here the shares total 100%.');
  add('Hours','(I8-H8)*24',3,'Excel stores times as fractions of a day. Convert the difference into hours by multiplying by 24.',[['08:00','11:00']]);
  add('IF','IF(I8>5,"High","Low")','Low','Test a condition. The first label is for TRUE and the second is for FALSE.');
  add('AND','AND(I9>5,J9>2)','TRUE','Every test must pass. Eight beats five and three beats two.');
  add('OR','OR(I8>5,J8=2)','TRUE','One passing test is enough. The second test succeeds here.');
  add('NOT','NOT(I8=4)','FALSE','Reverse a logical value. The comparison is true, so NOT returns false.');
  add('IFERROR','IFERROR(I8/J8,"Check")','Check','Dividing by zero fails. The second argument gives a fallback instead of an error.',[['Pear',7,0]]);
  add('COUNTIF','COUNTIF(H8:H10,"Pear")',2,'Count the cells that match the quoted label. Pear appears twice.');
  add('SUMIF','SUMIF(H8:H10,"Pear",I8:I10)',10,'Test column H and add only the matching values in I. Skip the plum.');
  add('AVERAGEIF','AVERAGEIF(H8:H10,"Pear",I8:I10)',5,'Keep only the pear rows, then average their values of 4 and 6.');
  add('SUMIFS','SUMIFS(I8:I10,H8:H10,"Pear",J8:J10,">2")',6,'Start with the values to total. Only the last row passes both tests.');
  add('COUNTIFS','COUNTIFS(H8:H10,"Pear",I8:I10,">5")',1,'Pair each range with a test. Count a row only if it passes every test.');
  add('SUMPRODUCT','SUMPRODUCT(I8:I10,J8:J10)',62,'Multiply across each row, then add the products: 8 + 24 + 30.');
  add('FILTER','SUM(FILTER(I8:I10,H8:H10="Pear"))',10,'FILTER keeps the two matching values, 4 and 6. SUM combines them.');
  add('VLOOKUP','VLOOKUP("Plum",H8:J10,3,0)',3,'Find Plum in the first column. Count across from H to column 3. Zero requires an exact match.');
  add('HLOOKUP','HLOOKUP("Sky",H8:J9,2,0)',7,'Search the first row for Sky and read down to the second row.',[['Sun','Sky','Sea'],[4,7,2]]);
  add('MATCH','MATCH("Plum",H8:H10,0)',2,'Zero requests an exact match. Plum is second within this range, even though it is on row 9.');
  add('INDEX','INDEX(I8:I10,2)',8,'Count from the top of the range. Position two returns the value in I9.');
  add('Lookup','INDEX(I8:I10,MATCH("Plum",H8:H10,0))',8,'MATCH finds position 2. INDEX uses that position in the parallel range to return 8.');
  add('CHOOSE','CHOOSE(J8,"Red","Blue")','Blue','The number selects a position in your list, starting at one.');
  for(const [key,result,tip] of [
    ['ROUND',2,'Pick the nearest whole number. Zero means no decimal places.'],
    ['ROUNDUP',3,'Round away from zero. Even a partial box needs a whole extra box.'],
    ['ROUNDDOWN',2,'Round toward zero to keep only complete groups.']
  ]) add(key,key+'(I8/J8,0)',result,tip,[['Boxes',7,3]]);
  add('MOD','MOD(I9,J9)',2,'Divide eight by three. Two full groups leave a remainder of two.');
  add('ABS','ABS(I8-I10)',2,'Absolute value removes the sign. A difference of −2 becomes a distance of 2.');
  const codes=[['Mint-42','Leaf'],['Rose-15','Bud']];
  function text(key,formula,result,tip,rows=codes){ add(key,formula,result,tip,rows); }
  text('CONCATENATE','CONCATENATE(I8," ",I9)','Leaf Bud','Join text in order. Insert a quoted space between the words.');
  text('LEFT','LEFT(H8,4)','Mint','Start at the left edge. The second argument sets the number of characters.');
  text('RIGHT','RIGHT(H8,2)','42','Count back from the end. These digits are still text.');
  text('MID','MID(H8,2,3)','int','Start at character two and take three characters. Positions start at one.');
  text('FIND','FIND("-",H8)',5,'Count from the left to the first dash. FIND returns its position.');
  text('SUBSTITUTE','SUBSTITUTE(H8,"-","/")','Mint/42','Supply the old text, then its replacement. Other characters stay intact.');
  text('LEN','LEN(H8)',7,'Count every character, including the dash and both digits.');
  text('VALUE','VALUE(RIGHT(H8,2))+1',43,'Turn the last two characters into a number before adding one.');
  text('TRIM','TRIM(H8)','Mint tea','Remove extra spaces at the edges and reduce repeated spaces between words to one.',[['  Mint   tea  ']]);
  text('LOWER','LOWER(I8)','leaf','Convert uppercase letters to lowercase for consistent labels.');
  text('UPPER','UPPER(I8)','LEAF','Convert letters to capitals. Numbers and symbols stay unchanged.');
  const dates=[['2024-02-05','2024-02-09'],['2024-03-11','2024-03-15']];
  function date(key,formula,result,tip){add(key,formula,result,tip,dates);}
  date('MONTH','MONTH(H8)',2,'Read the month as a number from 1 through 12. February is 2.');
  date('DAY','DAY(H8)',5,'Extract the day within the month, ignoring the month and year.');
  date('YEAR','YEAR(H8)',2024,'Extract the four-digit year from a date.');
  date('NETWORKDAYS','NETWORKDAYS(H8,I8)',5,'Count weekdays including both endpoints. This Monday to Friday span has five.');
  date('WEEKDAY','WEEKDAY(H8)',2,'Default numbering starts with Sunday as 1. This date falls on Monday.');
  date('EOMONTH','DAY(EOMONTH(H8,0))',29,'Zero keeps the same month. Read the day of its last date. This February is in a leap year.');
  date('EDATE','MONTH(EDATE(H8,2))',4,'Move the date forward two months. February becomes April.');
  date('TEXT','TEXT(H8,"yyyy-mm-dd")','2024-02-05','Use a quoted format to turn a date into a text label.');
  add('DATE','DAY(DATE(H8,I8,J8))',14,'Build a date in year, month, day order. DAY reads back the final component.',[[2025,6,14]]);
  add('LARGE','LARGE(I8:I10,2)',6,'Rank from largest to smallest: 8, 6, 4. Select position two.');
  add('SMALL','SMALL(I8:I10,2)',6,'Rank from smallest to largest: 4, 6, 8. Select position two.');
  add('MEDIAN','MEDIAN(I8:I10)',6,'Sort the values mentally. The middle value is six.');
  add('PERCENTILE.INC','PERCENTILE.INC(I8:I10,0.75)',7,'The 75th percentile sits halfway between the middle and highest values here.');
  add('STDEV.S','STDEV.S(I8:I10)',2,'Measure spread around the mean when the observations are a sample.');
  add('VAR.S','VAR.S(I8:I10)',4,'Sample variance is the square of the sample standard deviation.');
  add('STDEV.P','ROUND(STDEV.P(I8:I10),2)',1.63,'Use the population version for the full group. Round the result to two places.');
  const pairs=[[1,3],[2,5],[3,7]];
  add('CORREL','CORREL(H8:H10,I8:I10)',1,'These two series rise in perfect step, so their correlation is +1.',pairs);
  add('SLOPE','SLOPE(I8:I10,H8:H10)',2,'Put outcomes first and inputs second. Each extra input unit adds two to the outcome.',pairs);
  const cash=[[0.1,2,100]];
  add('FV','FV(H8,I8,0,-J8)',121,'Grow a deposit by 10% for two periods. Money paid in has a negative sign.',cash);
  add('PMT','ROUND(PMT(H8,I8,-J8),2)',57.62,'Use a rate per payment period. A negative loan amount gives a positive payment.',cash);
  add('PV','ROUND(PV(H8,I8,0,-J8),2)',82.64,'Discount a future amount for two periods to find its value today.',cash);
  add('NPV','NPV(0.1,H9:H10)+H8',10,'Discount future receipts only. Add the initial cost separately at time zero.',[[-90],[55],[60.5]]);
  add('IRR','ROUND(IRR(H8:H9),2)',0.1,'Start with an outflow, then a receipt. A return of 0.1 means 10% per period.',[[-100],[110]]);

  // Interactive lessons animate the change in the table instead of a formula.
  function tool(id,key,formula,tip,rows,after){
    examples[id]={key,formula,tip,rows,after,result:after.map(r=>r.join(' · ')).join('  /  ')};
  }
  tool('5-1','Remove duplicates','Data → Remove Duplicates → ID','Pick the column that identifies a record. The second copy of K7 drops out.',[['ID','Item'],['K7','Pen'],['M4','Pad'],['K7','Pen']],[['ID','Item'],['K7','Pen'],['M4','Pad']]);
  tool('5-2','Split a column','Data → Text to Columns → Delimited → |','Find the separator shared by every row. Split the text on each vertical bar.',[['Pen|Blue'],['Pad|Red']],[['Pen','Blue'],['Pad','Red']]);
  tool('7-1','Filter and sort','Filter: Tea → Sort: smallest first','Keep matching rows, then reorder the entire rows by their values.',[['Tea',8],['Milk',5],['Tea',3]],[['Tea',3],['Tea',8]]);
  tool('7-2','Conditional formatting','Highlight Cells Rules → Less Than → 5','Select the values and choose a threshold. Only values below five get the warning.',[['Ink',3],['Pen',8],['Pad',4]],[['Ink','⚠ 3'],['Pen',8],['Pad','⚠ 4']]);
  tool('7-3','Pivot table','Rows: Fruit → Values: Sum of units','Group labels in Rows. Put numbers in Values and choose how to combine them.',[['Fruit','Units'],['Pear',4],['Plum',8],['Pear',6]],[['Fruit','Sum'],['Pear',10],['Plum',8]]);
  tool('7-4','Choose a chart','Insert → Line chart','Use a line to follow change over time. Use bars for separate categories and a pie for shares of one whole.',[['Mon',2],['Tue',8],['Wed',5]],[['Mon','Tue','Wed'],['2 ↗','8 ↘','5']]);
  tool('7-5','Limit allowed values','Data Validation → List → S,M,L','Choose List and supply the allowed items. The dropdown helps prevent inconsistent entries.',[['Size'],['Small'],['medium']],[['Size'],['S ▾'],['M ▾']]);

  add('Margin','(I9-J9)/I9',0.625,'Divide the profit by the selling price for margin. For markup, the denominator is cost instead.');
  add('Rate','(I9-I8)*J8',8,'Work out the difference first. Multiply those four units by the rate of two.');
  add('Increase','I8*(1+J8/100)',4.08,'Convert the percentage to a fraction. Add one to keep the original amount as well as the increase.');
  add('Weighted mean','SUMPRODUCT(I8:I10,J8:J10)/SUM(J8:J10)',6.2,'Weight each value by the number of units. Divide the combined value of 62 by the ten units.');
  add('Net ratio','SUM(J8:J10)/(SUM(I8:I10)-SUM(H8:H10))',0.5,'Subtract returns from sales before dividing total cost by net sales. Keep the denominator grouped.',[[1,10,5],[2,12,6],[1,6,1]]);
  function context(f){
    // Describe the outer operation without showing cell addresses or the answer.
    let depth=0, ops='';
    for(const c of f.slice(1).replace(/"[^"]*"/g,'')){
      if(c==='(')depth++;
      else if(c===')')depth--;
      else if(!depth&&'+-*/<>='.includes(c))ops+=c;
    }
    if(/[<>=]/.test(ops))return 'Compare the calculated values. Check how the boundary itself should be treated.';
    if(ops.includes('-')&&ops.includes('/'))return 'Work out each ratio separately. Check the order of subtraction and group each denominator.';
    if(ops.includes('-'))return 'Check which quantity comes first. Swapping the two sides of a subtraction changes the sign.';
    if(ops.includes('/'))return 'Find the numerator and denominator separately. Check that the denominator represents the right base.';
    if(ops.includes('+'))return 'Calculate each part separately before combining them. Check for double counting.';
    if(ops.includes('*'))return 'Check that the rate and the quantity refer to the same units before multiplying.';
    if(/IF\(AND/.test(f))return 'Test every condition together, then choose the result for a pass or a failure.';
    if(/IF\(OR/.test(f))return 'Check whether any condition passes before choosing the result.';
    return '';
  }
  function arithmetic(f){
    if(f.includes('*(1+'))return 'Increase';
    if(f==='=(C3-B3)/C3')return 'Margin';
    if(f.includes(')*')&&!f.endsWith('*24'))return 'Rate';
    if(f.endsWith('*24'))return 'Hours';
    if(/[<>]/.test(f))return 'Compare';
    if(f.includes('0.7'))return 'Weights';
    if(f.includes('/')&&f.includes('-'))return 'Change';
    if(f.includes('*'))return 'Multiply';
    return f.includes('/')?'Divide':'Difference';
  }
  function repair(level){
    const broken=level.initialFormula;
    if(broken.includes('#REF!'))return 'Trace the missing reference. Decide whether it belongs in the calculation.';
    if(!broken.includes('IFERROR')&&level.solution.includes('IFERROR'))return 'Check how the formula behaves when a divisor is zero or a lookup fails.';
    if(broken.includes('VLOOKUP("'))return 'Check whether a fixed lookup key should follow the input cell.';
    const refs=s=>s.match(/[A-F]\d+/g)?.join();
    if(refs(broken)!==refs(level.solution))return 'Trace each reference back to its row. Check both ends of every range.';
    if(broken.includes('ROUND'))return 'Check the rounding direction and the number of decimal places.';
    if(/MATCH|LOOKUP/.test(broken))return 'Check the match mode and the position of the return field.';
    return 'Test the operators and constants against one row you can calculate by hand.';
  }
  function build(world,level){
    const id=world+'-'+level.levelNumber;
    const f=level.solution;
    let keys;
    if(level.interaction)keys=[id];
    else if(f){
      // Teach nested expressions from the inside out.
      const calls=f.replace(/"[^"]*"/g,'').match(/[A-Z0-9.]+(?=\()/g)||[];
      keys=[...new Set(calls.reverse())];
      if(!keys.length)keys=[arithmetic(f)];
      if(keys.includes('FILTER'))keys=['FILTER'];
      if(keys.includes('INDEX')&&keys.includes('MATCH'))keys=[...keys.filter(k=>k!=='INDEX'&&k!=='MATCH'),'Lookup'];
      if(keys.includes('MIN')&&keys.includes('MAX')&&f.includes('-MIN('))keys=['Spread'];
    }
    if(f?.startsWith('=SUMPRODUCT(')&&f.includes(')/SUM(')&&f.split('SUMPRODUCT').length===2)keys=[...keys.filter(k=>k!=='SUMPRODUCT'&&k!=='SUM'),'Weighted mean'];
    if(id==='100-6')keys=['Net ratio'];
    if(!keys?.length||keys.some(k=>!examples[k]))return null;
    const check=level.isBonus&&level.initialFormula&&f?repair(level):f?context(f):'';
    return {id,keys,clips:keys.map(k=>examples[k]),check,bonus:level.isBonus};
  }
  window.FableLessons={build,examples};
})();
