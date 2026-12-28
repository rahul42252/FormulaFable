// Reported historical figures, as published in the linked releases.
// Selection changes only the records and columns displayed, never the numbers.
window.FableInterviewData=(()=>{
  const sources={
    population:['US Census Bureau · Vintage 2024, tables 1–3','https://www.census.gov/newsroom/press-releases/2024/population-estimates-international-migration.html'],
    payroll:['US BLS · December 2024, table B','https://www.bls.gov/news.release/archives/empsit_01102025.htm'],
    apple:['Apple · FY2025 Form 10-K','https://www.sec.gov/Archives/edgar/data/320193/000032019325000079/aapl-20250927.htm'],
    microsoft:['Microsoft · FY2025 Form 10-K','https://www.sec.gov/Archives/edgar/data/789019/000095017025100235/msft-20250630.htm'],
    harbor:['Port of Los Angeles · 2024','https://portoflosangeles.org/Business/statistics/Container-Statistics/Historical-TEU-Statistics-2024']
  };
  // Census: July 2023 and 2024. Jobs: Oct–Dec seasonally adjusted monthly changes.
  // Financial columns run newest to oldest. All amounts in USD millions.
  // Port: loaded, empty and total imports, then exports in the same order, then total TEUs.
  // Air: monthly domestic and international passengers in millions, plus release URL.
  const census=[
    ["CA",39198693,39431263],
    ["TX",30727890,31290831],
    ["FL",22904868,23372215],
    ["NY",19737367,19867248],
    ["PA",13017721,13078751],
    ["IL",12642259,12710158],
    ["OH",11824034,11883304],
    ["GA",11064432,11180878],
    ["NC",10881189,11046024],
    ["MI",10083356,10140459],
    ["NJ",9379642,9500851],
    ["AZ",7473027,7582384],
    ["WA",7857320,7958180],
    ["SC",5387830,5478831],
    ["UT",3443222,3503613],
    ["NV",3214363,3267467],
    ["ID",1971122,2001619],
    ["DE",1036423,1051917]
  ];
  const jobs=[
    ["Mining & logging",0,1,-3],
    ["Construction",-1,8,8],
    ["Manufacturing",-52,25,-13],
    ["Wholesale",7.4,3.4,-3.5],
    ["Retail",8.8,-29.2,43.4],
    ["Transport & storage",-9.7,2.5,9.6],
    ["Utilities",-1.1,0,-0.3],
    ["Information",-2,4,10],
    ["Finance",5,11,13],
    ["Leisure & hospitality",-8,52,43],
    ["Government",34,30,33]
  ];
  const products=[
    ["iPhone",209586,201183,200583],
    ["Mac",33708,29984,29357],
    ["iPad",28023,26694,28300],
    ["Wearables / home / accessories",35686,37005,39845],
    ["Services",109158,96169,85200]
  ];
  const regions=[
    ["Americas",178353,167045,162560],
    ["Europe",111032,101328,94294],
    ["Greater China",64377,66952,72559],
    ["Japan",28703,25052,24257],
    ["Other Asia Pacific",33696,30658,29615]
  ];
  const liabilities=[
    ["Payables",27724,21996],
    ["Short-term debt",0,6693],
    ["Current long-term debt",2999,2249],
    ["Accrued pay",13709,12564],
    ["Income taxes due",7211,5017],
    ["Unearned revenue",64555,57582]
  ];
  const assets=[
    ["Cash & equivalents",35934,29943],
    ["Securities",18763,35228],
    ["Net receivables",39777,33410],
    ["Vendor receivables",33180,32833],
    ["Inventory",5718,7286],
    ["Other",14585,14287]
  ];
  const profit=[
    [2025,281724,128528,101832],
    [2024,245122,109433,88136],
    [2023,211915,88523,72361]
  ];
  const port=[
    ["Jan",441763.05,179,441942.05,126553.75,287156.5,413710.25,855652.3],
    ["Feb",408764.1,139,408903.1,132754.5,239776.5,372531,781434.1],
    ["Mar",379541.55,1018.45,380560,144717.8,218139.25,362857.05,743417.05],
    ["Apr",416928.85,253,417181.85,133046.25,220109,353155.25,770337.1],
    ["May",390662.7,467.85,391130.55,125962.75,235800,361762.75,752893.3],
    ["Jun",428752.8,545,429297.8,122515,275944.25,398459.25,827757.05],
    ["Jul",501280.9,358.45,501639.35,114888.75,323072.25,437961,939600.35],
    ["Aug",509362.7,1336.6,510699.3,121743.75,328154,449897.75,960597.05],
    ["Sep",497803.05,2083.85,499886.9,114702.25,340117.25,454819.5,954706.4],
    ["Oct",462740.25,512.25,463252.5,122715.75,319057.5,441773.25,905025.75],
    ["Nov",458164.7,238.85,458403.55,124117,301794.5,425911.5,884315.05],
    ["Dec",460915.5,397,461312.5,110483.75,349820.5,460304.25,921616.75]
  ];
  const air=[
    ["Jun",77.2,12.5,"https://www.bts.gov/newsroom/june-2024-us-airline-traffic-data-67-same-month-last-year"],
    ["Jul",78.8,13,"https://www.bts.gov/newsroom/july-2024-us-airline-traffic-data-45-same-month-last-year-0"],
    ["Aug",74.8,12,"https://www.bts.gov/newsroom/august-2024-us-airline-traffic-data-45-same-month-last-year"],
    ["Sep",68,9.5,"https://www.bts.gov/newsroom/september-2024-us-airline-traffic-data-16-same-month-last-year"],
    ["Oct",73.1,9.8,"https://www.bts.gov/newsroom/october-2024-us-airline-traffic-data-02-same-month-last-year"],
    ["Nov",67.7,9.4,"https://www.bts.gov/newsroom/november-2024-us-airline-traffic-data-down-08-same-month-last-year"],
    ["Dec",72.1,11.2,"https://www.bts.gov/newsroom/december-2024-us-airline-traffic-data-59-december-2023"]
  ];

  const cases=[
    [
      ['population','July population estimates · residents',['State','2023','2024'],census.slice(0,9),5],
      ['payroll','Monthly job changes · thousands, seasonally adjusted',['Industry','Nov 2024','Dec 2024'],jobs.map(([s,,b,c])=>[s,b,c]),6],
      ['population','Market expansion · residents in July',['State','2023','2024'],census.slice(9),4],
      ['payroll','Monthly job changes · thousands, seasonally adjusted',['Industry','Oct 2024','Nov 2024'],jobs.map(([s,a,b])=>[s,a,b]),5],
      ['population','Market screening · residents in July',['State','2023','2024'],census,6]
    ],[
      ['apple','Category net sales · USD millions',['Category','FY25','FY24','FY23'],products,4],
      ['apple','Regional net sales · USD millions',['Market','FY25','FY24','FY23'],regions,4],
      ['microsoft','Annual income statement · USD millions',['FY','Revenue','Operating income','Net income'],profit,3],
      ['microsoft','Current liabilities · USD millions',['Item','FY25','FY24'],liabilities,5],
      ['apple','Current assets · USD millions',['Item','FY25','FY24'],assets,5]
    ],[
      ['harbor','Port throughput · 2024, twenty-foot equivalent units (TEUs)',['Month','Imports','Exports','Total TEUs'],port.map(p=>[p[0],p[3],p[6],p[7]]),5],
      ['air','US airlines · 2024, millions of passengers, unadjusted',['Month','Domestic','International'],air.map(a=>a.slice(0,3)),4],
      ['harbor','Outbound containers · 2024, TEUs',['Month','Loaded','Empty','Exports'],port.map(p=>[p[0],p[4],p[5],p[6]]),4],
      ['air','US airlines · 2024, millions of passengers, unadjusted',['Month','International','Domestic'],air.map(([m,d,i])=>[m,i,d]),6],
      ['harbor','Loaded freight · 2024, TEUs',['Month','Inbound','Outbound'],port.map(p=>[p[0],p[1],p[4]]),6]
    ]
  ];
  function sheet(role,id,seed,check=false){
    const [source,unit,columns,pool,size]=cases[role][id];
    const offset=(seed+id*7+(check?1:0))%pool.length;
    const rows=Array.from({length:size},(_,i)=>pool[(offset+i)%pool.length]);
    function pin(record,position){
      const at=rows.indexOf(record);
      if(at>=0)rows[at]=rows[position];
      rows[position]=record;
    }
    // Preserve lookup keys and test both sides of decision rules.
    if(role===1&&id===3)pin(pool[3],check?4:1);
    if(role===2&&id===3)pin(pool[4],check?1:3);
    if(role===1&&id===1)pin(pool[Boolean(seed%2)!==check?2:[0,1,3,4][Math.floor(seed/2)%4]],0);
    if(role===2&&id===1)pin(pool[Boolean(seed%2)!==check?[3,4,5][Math.floor(seed/2)%3]:[0,1,2,6][Math.floor(seed/2)%4]],0);
    if(role===0&&id===4){
      pin(pool[1],1);
      pin(pool[check?7:0],2);
    }
    const links=source==='air'?rows.map(row=>[row[0],air.find(a=>a[0]===row[0])[3]]):[sources[source]];
    return {rows:[columns,...rows],unit,links,source};
  }
  return {sheet};
})();
