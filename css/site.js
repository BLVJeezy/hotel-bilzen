// Villa Amano · gedeeld gedrag voor subpagina's
(function(){
 const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.1});
 document.querySelectorAll('.rv').forEach((el,i)=>{el.style.transitionDelay=(i%4)*90+'ms';io.observe(el)});
 const d=document.getElementById('drawer');window.drawer=o=>{if(!d)return;d.classList.toggle('open',o);document.body.style.overflow=o?'hidden':''};
 const p=location.pathname.replace(/\/$/,'')||'/';document.querySelectorAll('.mainnav a,.dr-nav a').forEach(a=>{const h=a.getAttribute('href').replace(/\/$/,'')||'/';if(h!=='/'&&p.startsWith(h))a.classList.add('on')});
 // Omgeving-dropdown (desktop)
 (function(){const nav=document.querySelector('.mainnav');if(!nav||nav.querySelector('.ni-area'))return;const A=[["/omgeving/haspengouw-fietsen", "Haspengouw per fiets", "vanaf de deur", "Boomgaarden en bloesems"], ["/omgeving/bilzen", "Bilzen", "± 2 km", "Centrum en Munsterbos"], ["/omgeving/alden-biesen", "Alden Biesen", "± 5 km", "Kasteel en tuinen"], ["/omgeving/riemst", "Riemst", "± 10 km", "Mergelgrotten en wijnkasteel"], ["/omgeving/tongeren", "Tongeren", "± 10 km", "Oudste stad van België"], ["/omgeving/hasselt", "Hasselt", "± 15 km", "Shoppen en Japanse Tuin"], ["/omgeving/lanaken", "Lanaken", "± 15 km", "Pietersheim en de Maas"], ["/omgeving/genk", "Genk", "± 20 km", "C-mine en Hoge Kempen"], ["/omgeving/maastricht", "Maastricht", "± 20 km", "Net over de grens"], ["/omgeving/sint-truiden", "Sint-Truiden", "± 30 km", "Hart van Haspengouw"]];
  const w=document.createElement('span');w.className='ni-area';
  w.innerHTML='<a role="button" tabindex="0" aria-haspopup="true">Omgeving <i class="chev"></i></a><div class="area-mega"><div class="side"><span class="caps">Vanuit Villa Amano</span><h4>Omgeving</h4><p>Van om de hoek tot een halfuur rijden. Afstanden gemeten vanaf de villa in Bilzen-Hoeselt.</p></div><div class="grid">'+A.map(x=>'<a href="'+x[0]+'"'+(location.pathname.replace(/\/$/,'')===x[0]?' class="on"':'')+'><span>'+x[2]+'</span><b>'+x[1]+'</b><small>'+x[3]+'</small></a>').join('')+'</div></div>';
  const ref=[...nav.children].find(a=>/\/over-ons/.test(a.getAttribute('href')||''));nav.insertBefore(w,ref||null);
  if(location.pathname.startsWith('/omgeving'))w.firstChild.classList.add('on');
  const hdr=document.querySelector('header.site');if(hdr)hdr.style.position=hdr.style.position||'';})();
 // cookie banner
 let c=null;try{c=localStorage.getItem('va_ck')}catch(e){}
 if(!c){const b=document.createElement('div');b.className='ck show';b.innerHTML='<p>We gebruiken alleen noodzakelijke cookies en, als je dat goedvindt, anonieme statistieken. <a href="/cookies" style="color:var(--gold2)">Meer info</a></p><div class="b"><button id="ckNo">Alleen nodig</button><button class="ok" id="ckOk">Akkoord</button></div>';document.body.appendChild(b);
  const set=v=>{try{localStorage.setItem('va_ck',v)}catch(e){}b.remove()};b.querySelector('#ckOk').onclick=()=>set('all');b.querySelector('#ckNo').onclick=()=>set('min')}
})();
