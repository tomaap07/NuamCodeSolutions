const grid = document.querySelector('#factor-grid');
const values = ['0.12500000','0.08000000','0.04500000','0.00000000','0.17250000','0.09000000','0.10000000','0.12500000','0.15000000','0.11250000','0.09000000','0.12500000','0.10000000','0.11000000','0.09000000','0.08500000','0.07500000','0.03000000','0.00000000','0.01500000','0.02500000','0.06000000','0.07000000','0.04000000','0.02000000','0.01000000','0.00500000','0.00000000','0.00000000'];
if(grid) values.forEach((value,index)=>{const item=document.createElement('div');item.className='factor';item.innerHTML=`<span>F${index+1}</span><strong>Factor ${String(index+1).padStart(2,'0')}</strong><small>${value}</small>`;grid.appendChild(item)});
const toggle=document.querySelector('.menu-toggle');const nav=document.querySelector('.main-nav');
toggle.addEventListener('click',()=>{const open=nav.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open))});
nav.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>{nav.classList.remove('open');toggle.setAttribute('aria-expanded','false')}));
