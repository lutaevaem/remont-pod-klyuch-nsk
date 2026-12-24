// Run once on a clean checkout in Vercel. Source images stay untouched.
const fs = require('node:fs');
const sharp = require('sharp');
const dir = 'assets/project-cases';
const variants = {};
let original = 0, mobile = 0, total = 0;
async function encode(file) {
  const size = fs.statSync(file).size;
  const meta = await sharp(file).metadata();
  const width = meta.orientation >= 5 ? meta.height : meta.width;
  const options = [];
  for (const w of new Set([320,640,960,1440,1920,Math.min(width,1920)])) {
    if (w > width) continue;
    const out = file + '.' + w + '.webp';
    const data = await sharp(file).rotate().resize({width:w,withoutEnlargement:true})
      .webp({quality:89,effort:3,smartSubsample:true}).toBuffer();
    if (data.length >= size) continue;
    fs.writeFileSync(out,data);
    options.push([w,data.length]);
  }
  total++;
  original += size;
  mobile += options.find(([w])=>w>=960)?.[1] ?? size;
  if (options.length) variants['/'+file] = [...options.map(([w])=>w),...(options.at(-1)[0]<Math.min(width,1920)?[-width]:[])];
}
function responsive(url, sizes) {
  try {
    const {pathname,hostname} = new URL(url,location.href);
    if (![location.hostname,'remont-pod-klyuch-nsk.vercel.app','usoltsev.space','www.usoltsev.space'].includes(hostname)) return '';
    const widths = photoWidths[pathname];
    if (!widths) return '';
    const set = widths.map(w=>w<0?pathname+' '+(-w)+'w':pathname+'.'+w+'.webp '+w+'w').join(', ');
    return 'sizes="'+sizes+'" srcset="'+set+'" ';
  } catch { return ''; }
}
function patch(path, entries) {
  let code = fs.readFileSync(path,'utf8');
  for (const [variable,sizes] of entries) {
    const marker = '<img src="${escapeHtml('+variable+')}';
    if (!code.includes(marker)) throw Error('Image template changed in '+path);
    code = code.replace(marker,'<img ${responsive('+variable+', "'+sizes+'")}src="${escapeHtml('+variable+')}');
  }
  const header = 'const photoWidths='+JSON.stringify(variants)+';\n'+responsive.toString()+'\n';
  const fallback = "document.addEventListener('error',function(e){const img=e.target;if(img instanceof HTMLImageElement && img.hasAttribute('srcset') && img.src.includes('/assets/project-cases/')){img.removeAttribute('srcset');img.removeAttribute('sizes');}},true);";
  fs.writeFileSync(path,'(()=>{\n'+header+fallback+'\n'+code+'\n})();');
}
(async()=>{
  for (const name of fs.readdirSync(dir,{recursive:true}).sort()) {
    if (/^[a-zA-Z0-9_./-]+\.(jpe?g|png)$/i.test(name)) await encode(dir+'/'+name);
  }
  if (!total) throw Error('Missing photo directory contents');
  const card = '(max-width: 760px) 100vw, (max-width: 1150px) 52vw, 480px';
  const large = '(max-width: 980px) 100vw, 900px';
  patch('home-projects.js',[['image',card]]);
  patch('projects/projects.js',[['image',large],['image','140px'],['preview',card]]);
  patch('projects/project/project-case.js',[['url',large],['cover',large]]);
  const gallery = fs.readFileSync('case-gallery.js','utf8');
  if (!gallery.includes('img.currentSrc || img.src')) throw Error('Review lightbox source');
  fs.writeFileSync('case-gallery.js',gallery.replace('img.currentSrc || img.src','img.src'));
  console.log('Portfolio build:', JSON.stringify({total,optimized:Object.keys(variants).length,original,mobile960:mobile}));
})().catch(err=>{ console.error(err); process.exitCode=1; });
