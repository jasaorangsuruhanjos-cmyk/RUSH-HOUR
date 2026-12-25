/* RushHour pricing parity helpers — JOS rates, minimum crew and route fare. */
(function(){
 'use strict';
 if(window.__rushHourPricingRulesLoaded)return;
 window.__rushHourPricingRulesLoaded=true;
 const $=id=>document.getElementById(id);
 let pickupCalc=null,pickupBusy=false,pickupTimer=null;
 const rupiah=n=>'Rp'+Math.round(n).toLocaleString('id-ID');
 function selectedName(){
  return typeof selectedService!=='undefined' ? (selectedService?.dataset?.name||'') : '';
 }
 function applyMinimum(){
  const detail=String($('serviceDetail')?.value||'');
  const select=$('mitraCount');
  if(!select)return;
  const match=detail.match(/minimal\s*(\d+)\s*mitra/i);
  const min=match?Math.max(1,Math.min(10,Number(match[1]))):1;
  const service=selectedName();
  const driverDays=service==='Jasa Supir'&&/keluar kota/i.test(detail);
  const acUnits=service==='Jasa Cuci AC';
  const installPoints=service==='Instalasi Listrik'&&/Pemasangan instalasi baru/i.test(detail);
  const label=document.querySelector('label[for="mitraCount"]');
  if(label)label.textContent=driverDays?'Jumlah hari perjalanan':acUnits?'Jumlah unit AC':installPoints?'Jumlah titik instalasi':'Jumlah mitra yang dibutuhkan';
  [...select.options].forEach(option=>{
   const value=Number(option.value);
   option.disabled=value<min||(driverDays&&value>7);
  });
  if(Number(select.value||1)<min)select.value=String(min);
  if(driverDays&&Number(select.value)>7)select.value='7';
  select.dataset.rhMinimum=String(min);
  if(typeof updateOrderEstimate==='function'&&detail)updateOrderEstimate(detail);
 }
 function mountPickupFields(){
  const choices=$('serviceChoices');
  if(!choices||$('rhPickupDeliveryWrap'))return;
  const wrap=document.createElement('div');
  wrap.id='rhPickupDeliveryWrap';
  wrap.hidden=true;
  wrap.innerHTML=`
   <div style="margin:12px 0;padding:13px;border:1px solid #dbe8f2;border-radius:14px;background:#f8fbff">
    <b style="display:block;margin-bottom:8px;color:#173f60">Rute antar jemput</b>
    <label class="field" for="rhPickupAddress">Alamat penjemputan</label>
    <input id="rhPickupAddress" type="text" autocomplete="street-address" placeholder="Masukkan alamat penjemputan di Jabodetabek">
    <label class="field" for="rhDeliveryAddress" style="margin-top:9px">Alamat tujuan</label>
    <input id="rhDeliveryAddress" type="text" autocomplete="street-address" placeholder="Masukkan alamat tujuan di Jabodetabek">
    <small id="rhPickupFareStatus" style="display:block;margin-top:9px;color:#536b80">Tarif otomatis: Rp50.000 untuk 5 km pertama, lalu Rp3.000 per km tambahan.</small>
   </div>`;
  choices.insertAdjacentElement('afterend',wrap);
  ['rhPickupAddress','rhDeliveryAddress'].forEach(id=>{
   $(id).addEventListener('input',schedulePickupCalc);
   $(id).addEventListener('change',schedulePickupCalc);
  });
 }
 function refreshService(){
  mountPickupFields();
  const wrap=$('rhPickupDeliveryWrap');
  if(!wrap)return;
  const active=selectedName()==='Jasa Antar Jemput';
  wrap.hidden=!active;
  if(!active){pickupCalc=null;return;}
  if(pickupCalc&&pickupCalc.from===$('rhPickupAddress')?.value.trim()&&pickupCalc.to===$('rhDeliveryAddress')?.value.trim())return;
  const detail=$('serviceDetail');
  if(detail)detail.value='';
  const estimate=$('priceEstimate');
  if(estimate)estimate.textContent='Estimasi harga akhir: isi alamat penjemputan dan tujuan untuk menghitung tarif.';
 }
 async function geocode(address){
  const url='https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=id&bounded=1&viewbox=106.3,-5.8,107.3,-6.9&q='+encodeURIComponent(address+', Jabodetabek, Indonesia');
  const response=await fetch(url,{headers:{Accept:'application/json'}});
  if(!response.ok)throw new Error('Pencarian alamat sedang sibuk. Coba lagi sebentar.');
  const rows=await response.json();
  if(!rows?.length)throw new Error('Alamat tidak ditemukan di area Jabodetabek. Perjelas alamat.');
  return {lat:Number(rows[0].lat),lon:Number(rows[0].lon)};
 }
 function schedulePickupCalc(){
  clearTimeout(pickupTimer);pickupCalc=null;
  pickupTimer=setTimeout(calculatePickupFare,650);
 }
 async function calculatePickupFare(){
  if(selectedName()!=='Jasa Antar Jemput')return;
  const from=$('rhPickupAddress')?.value.trim()||'',to=$('rhDeliveryAddress')?.value.trim()||'';
  const status=$('rhPickupFareStatus');
  if(!from||!to){if(status)status.textContent='Isi kedua alamat untuk menghitung tarif otomatis.';return;}
  if(pickupBusy)return;
  pickupBusy=true;if(status)status.textContent='Menghitung jarak rute kendaraan...';
  try{
   const a=await geocode(from),b=await geocode(to);
   const routeUrl='https://router.project-osrm.org/route/v1/driving/'+a.lon+','+a.lat+';'+b.lon+','+b.lat+'?overview=false&steps=false';
   const response=await fetch(routeUrl);
   if(!response.ok)throw new Error('Pengukur jarak sedang tidak tersedia.');
   const data=await response.json();
   if(data.code!=='Ok'||!data.routes?.length)throw new Error('Rute kendaraan tidak ditemukan.');
   const distanceKm=data.routes[0].distance/1000;
   const extraKm=Math.max(0,Math.ceil(distanceKm-5-1e-9));
   const fare=50000+extraKm*3000,admin=Math.round(fare*.20),total=fare+admin;
   pickupCalc={from,to,distanceKm,fare,admin,total};
   const detail=$('serviceDetail');
   if(detail)detail.value='Tarif antar jemput — '+rupiah(fare)+' | Jarak rute '+distanceKm.toFixed(1)+' km | Jemput: '+from+' | Tujuan: '+to;
   const estimate=$('priceEstimate');
   if(estimate)estimate.innerHTML='Estimasi total: '+rupiah(total)+'<small>Jarak rute '+distanceKm.toFixed(1)+' km. Tarif jasa '+rupiah(fare)+' + Admin RUSH HOUR 20% '+rupiah(admin)+'. Kilometer di atas 5 km dibulatkan ke atas.</small>';
   const summary=$('selectedChoiceSummary');
   if(summary)summary.textContent='Tarif antar jemput otomatis berdasarkan jarak '+distanceKm.toFixed(1)+' km: '+rupiah(fare);
   if(status)status.innerHTML='Jarak rute: <b>'+distanceKm.toFixed(1)+' km</b><br>Tarif jasa: <b>'+rupiah(fare)+'</b><br>Admin RUSH HOUR 20%: <b>'+rupiah(admin)+'</b><br><b>Estimasi total: '+rupiah(total)+'</b>';
  }catch(error){
   pickupCalc=null;
   if(status)status.textContent=error.message;
   const estimate=$('priceEstimate');
   if(estimate)estimate.textContent='Tarif belum dapat dihitung. Periksa alamat atau coba lagi.';
  }finally{pickupBusy=false;}
 }
 document.addEventListener('change',event=>{
  if(event.target?.id==='serviceDetail')applyMinimum();
  if(event.target?.id==='mitraCount'&&Number(event.target.value)<Number(event.target.dataset.rhMinimum||1)){
   event.target.value=event.target.dataset.rhMinimum||'1';
  }
 });
 document.addEventListener('click',event=>{
  if(event.target?.closest?.('#serviceChoices'))setTimeout(applyMinimum,0);
  if(event.target?.closest?.('.service'))setTimeout(refreshService,0);
  if(event.target?.closest?.('#rushHourSendOrderButton')&&selectedName()==='Jasa Antar Jemput'&&!pickupCalc){
   event.preventDefault();event.stopImmediatePropagation();
   alert('Lengkapi alamat penjemputan dan tujuan sampai tarif otomatis muncul sebelum mengirim pesanan.');
  }
 },true);
 document.addEventListener('input',event=>{
  if(event.target?.id==='rhPickupAddress'||event.target?.id==='rhDeliveryAddress')schedulePickupCalc();
 });
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{mountPickupFields();applyMinimum();refreshService();},{once:true});
 else{mountPickupFields();applyMinimum();refreshService();}
})();