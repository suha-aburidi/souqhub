const {chromium}=require('playwright-core'),fs=require('fs')
const creds={email:process.env.MERCHANT_EMAIL,password:process.env.MERCHANT_PASSWORD}
if (!creds.email || !creds.password) throw Error('Provide local test credentials via MERCHANT_EMAIL and MERCHANT_PASSWORD')
const url=new URL(process.env.MERCHANT_URL || 'http://127.0.0.1:5178')
if (!['localhost','127.0.0.1'].includes(url.hostname)) throw Error('Use a local development server')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
 const p=await b.newPage({viewport:{width:1440,height:940}})
 p.setDefaultTimeout(150000)
 let calls=[]
 p.on('requestfinished',r=>{if(r.url().includes('/api/merchant/'))calls.push([r.url().split('/merchant/')[1],Math.round(r.timing().responseEnd)])})
 await p.goto(new URL('/login',url).href)
 await p.fill('input[type=email]',creds.email)
 await p.fill('input[type=password]',creds.password)
 await p.click('.auth-submit')
 await p.waitForSelector('.sales-day')
 const results=[]
 for(let i=0;i<Number(process.argv[2]||5);i++){
 await p.click('.shop-brand')
 await p.waitForSelector('.shop-hero')
 calls=[]
 const start=await p.evaluate(()=>{const start=performance.now();document.querySelector('.shop-nav a[href="/merchant"]').click();return start})
 await p.waitForFunction(()=>document.querySelector('.sales-day')&&document.querySelectorAll('.metrics b').length===4)
 const ms=await p.evaluate(start=>new Promise(r=>requestAnimationFrame(()=>r(Math.round(performance.now()-start)))),start)
 const metrics=await p.locator('.metrics b').allTextContents()
 results.push({ms,metrics,calls})
 console.log(ms,metrics,calls)
 fs.writeFileSync('dashboard-rerun.json',JSON.stringify(results,null,2))
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,280));process.exitCode=1})
