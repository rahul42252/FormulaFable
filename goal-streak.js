// A local learning streak. Never credit a Daily Challenge or update scores.
// UTC ordinals of local calendar dates keep consecutive dates one day apart at DST.
function learningStreak(days, todayKey) {
  const ordinal = key => {
    const [year,month,day] = key.split("-").map(Number);
    return Date.UTC(year,month-1,day)/86400000;
  };
  const today = ordinal(todayKey);
  const dates = Object.keys(days).filter(k=>days[k].goalMet).map(ordinal)
    .filter(day=>day<=today).sort((a,b)=>a-b);
  let count=0, freeze=false, recharge=0, last, protectedDay;
  for(const day of dates){
    const gap=day-last;
    if(gap===2 && freeze){
      protectedDay=day-1;
      freeze=false;
      recharge=0;
    }else if(gap!==1){
      count=0;
      freeze=true;
      recharge=0;
      protectedDay=undefined;
    }
    count++;
    if(!freeze && ++recharge===7)freeze=true;
    last=day;
  }
  const gap=today-last;
  if(gap>2 || (gap===2 && !freeze))return {count:0,freeze:false};
  if(gap===2)return {count,freeze:false,protectedYesterday:true,remaining:7};
  return {count,freeze,protectedYesterday:protectedDay===today-1,remaining:7-recharge};
}
