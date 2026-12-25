/* RushHour pricing parity helpers — JOS minimum crew rules. */
(function(){
 'use strict';
 if(window.__rushHourPricingRulesLoaded)return;
 window.__rushHourPricingRulesLoaded=true;
 const $=id=>document.getElementById(id);
 function applyMinimum(){
  const detail=String($('serviceDetail')?.value||'');
  const select=$('mitraCount');
  if(!select)return;
  const match=detail.match(/minimal\s*(\d+)\s*mitra/i);
  const min=match?Math.max(1,Math.min(10,Number(match[1]))):1;
  [...select.options].forEach(option=>{
   const value=Number(option.value);
   option.disabled=value<min;
  });
  if(Number(select.value||1)<min)select.value=String(min);
  select.dataset.rhMinimum=String(min);
  if(typeof updateOrderEstimate==='function')updateOrderEstimate(detail);
 }
 document.addEventListener('change',event=>{
  if(event.target?.id==='serviceDetail')applyMinimum();
  if(event.target?.id==='mitraCount'&&Number(event.target.value)<Number(event.target.dataset.rhMinimum||1)){
   event.target.value=event.target.dataset.rhMinimum||'1';
  }
 });
 document.addEventListener('click',event=>{
  if(event.target?.closest?.('#serviceChoices'))setTimeout(applyMinimum,0);
 });
 document.addEventListener('DOMContentLoaded',applyMinimum,{once:true});
 setTimeout(applyMinimum,0);
})();