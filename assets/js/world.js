(()=>{
"use strict";
const langs={zh:"简体中文",en:"English",ar:"العربية",es:"Español",ru:"Русский",fr:"Français",pt:"Português",fa:"فارسی"};
Object.assign(langs,{"ja": "日本語", "ko": "한국어", "vi": "Tiếng Việt", "th": "ไทย", "id": "Bahasa Indonesia", "ms": "Bahasa Melayu", "hi": "हिन्दी", "tr": "Türkçe", "de": "Deutsch", "it": "Italiano", "nl": "Nederlands", "pl": "Polski"});
const key="yw.locale.v1",doc=document.documentElement;
const shop=/^\/(en\/)?(catalog|\d+\/p\/)/.test(location.pathname);
const native=shop?(location.pathname.startsWith("/en/")?"en":"zh"):localStorage.getItem("ywai.language")==="en"?"en":"zh";
const pref=localStorage.getItem(key);
const code=Object.hasOwn(langs,pref)&&!["en","zh"].includes(pref)?pref:native;
const extra=!["en","zh"].includes(code);
const labels={
 zh:"首页|社区|AI 工具|商家|活动|接单|登录 / 入场|在义乌，找好货|找商家|按品类找|玩具|饰品|箱包|找 AI 工具|看接单大厅|逛社区|商家入驻|加站长微信|店名、铺位、主营产品|搜索|我的|全部|义乌AI圈|接单大厅|档口选品|暂无匹配商品|在我的档口发布商品|查看订单|站长派单|认证后提交需求|我的进度|活动报名|发布|评论|收藏|最新|热度|筛选",
 ar:"الرئيسية|المجتمع|أدوات الذكاء الاصطناعي|الموردون|الفعاليات|المهام|دخول|اكتشف منتجات ييوو|ابحث عن مورد|حسب الفئة|ألعاب|إكسسوارات|حقائب|أدوات الذكاء الاصطناعي|تصفح المهام|المجتمع|انضم كمورد|وي تشات الإدارة|المتجر أو الجناح أو المنتج|بحث|حسابي|الكل|Yiwu AI Circle|المهام|المنتجات|لا توجد منتجات مطابقة|أضف منتجًا|عرض الطلبات|إدارة المهام|توثيق المتجر|تقدمي|تسجيل الفعالية|نشر|تعليق|حفظ|الأحدث|الأكثر رواجًا|تصفية",
 es:"Inicio|Comunidad|IA|Proveedores|Eventos|Tareas|Entrar|Descubre productos de Yiwu|Buscar proveedores|Categorías|Juguetes|Accesorios|Bolsos|Herramientas de IA|Explorar tareas|Comunidad|Registrar mi tienda|WeChat del equipo|Tienda, puesto o producto|Buscar|Perfil|Todo|Yiwu AI Circle|Tareas|Productos|Sin resultados|Publicar producto|Ver pedidos|Administrar tareas|Verificar tienda|Mi progreso|Inscripción|Publicar|Comentar|Guardar|Recientes|Popular|Filtrar",
 ru:"Главная|Сообщество|ИИ|Поставщики|События|Заказы|Войти|Найдите товары в Иу|Найти поставщика|Категории|Игрушки|Украшения|Сумки|Инструменты ИИ|Все заказы|Сообщество|Открыть магазин|WeChat сайта|Магазин, павильон или товар|Поиск|Профиль|Все|Yiwu AI Circle|Биржа заказов|Товары|Товары не найдены|Добавить товар|Заказы|Для администратора|Подтвердить магазин|Мой прогресс|Регистрация|Опубликовать|Ответить|Сохранить|Новые|Популярные|Фильтр",
 fr:"Accueil|Communauté|IA|Fournisseurs|Agenda|Missions|Connexion|Découvrez les produits de Yiwu|Trouver un fournisseur|Catégories|Jouets|Accessoires|Sacs|Outils IA|Voir les missions|Communauté|Inscrire ma boutique|WeChat du site|Boutique, stand ou produit|Rechercher|Profil|Tout|Yiwu AI Circle|Missions|Produits|Aucun résultat|Publier un produit|Commandes|Administration|Vérifier ma boutique|Mon suivi|Inscription|Publier|Commenter|Enregistrer|Récents|Populaires|Filtrer",
 pt:"Início|Comunidade|IA|Fornecedores|Eventos|Tarefas|Entrar|Descubra produtos de Yiwu|Buscar fornecedores|Categorias|Brinquedos|Acessórios|Bolsas|Ferramentas de IA|Ver tarefas|Comunidade|Cadastrar loja|WeChat do site|Loja, box ou produto|Buscar|Perfil|Todos|Yiwu AI Circle|Tarefas|Produtos|Nenhum resultado|Publicar produto|Ver pedidos|Administração|Verificar loja|Meu progresso|Inscrição|Publicar|Comentar|Salvar|Recentes|Popular|Filtrar",
 fa:"خانه|انجمن|هوش مصنوعی|فروشندگان|رویدادها|سفارش‌ها|ورود|کالاهای شهر ایوو را پیدا کنید|جستجوی فروشنده|دسته‌بندی‌ها|اسباب‌بازی|زیورآلات|کیف|ابزارهای هوش مصنوعی|مشاهده سفارش‌ها|انجمن|ثبت فروشگاه|وی‌چت مدیر|فروشگاه، غرفه یا کالا|جستجو|حساب من|همه|Yiwu AI Circle|سفارش‌ها|کالاها|کالایی یافت نشد|افزودن کالا|دیدن سفارش‌ها|مدیریت سفارش‌ها|تأیید فروشگاه|وضعیت من|ثبت‌نام|انتشار|نظر|ذخیره|تازه‌ها|محبوب|فیلتر"
};
Object.assign(labels,{"ja": "ホーム|コミュニティ|AIツール|出店者|イベント|仕事|ログイン|義烏で商品を探す|出店者を探す|カテゴリー|おもちゃ|アクセサリー|バッグ|AIツールを探す|仕事を探す|コミュニティを見る|出店する|運営のWeChat|店舗名・ブース・商品|検索|マイページ|すべて|Yiwu AI Circle|仕事一覧|商品一覧|該当商品なし|商品を登録|注文を見る|仕事を依頼|認証後に依頼|進捗状況|イベント申込|投稿|コメント|保存|新着|人気|絞り込み", "ko": "홈|커뮤니티|AI 도구|공급업체|행사|일감|로그인|이우에서 상품 찾기|공급업체 찾기|카테고리|장난감|액세서리|가방|AI 도구 찾기|일감 보기|커뮤니티 보기|입점 신청|운영팀 위챗|상점명, 매장 번호, 상품|검색|내 계정|전체|Yiwu AI Circle|일감 목록|매장 상품|일치하는 상품 없음|상품 등록|주문 보기|일감 배정|인증 후 의뢰|진행 상황|행사 신청|게시|댓글|저장|최신순|인기순|필터", "vi": "Trang chủ|Cộng đồng|Công cụ AI|Nhà cung cấp|Sự kiện|Việc làm|Đăng nhập|Tìm hàng tại Nghĩa Ô|Tìm nhà cung cấp|Danh mục|Đồ chơi|Phụ kiện|Túi xách|Tìm công cụ AI|Xem việc làm|Xem cộng đồng|Mở gian hàng|WeChat hỗ trợ|Tên cửa hàng, gian hàng, sản phẩm|Tìm|Tài khoản|Tất cả|Yiwu AI Circle|Việc làm|Sản phẩm|Không có sản phẩm phù hợp|Đăng sản phẩm|Xem đơn hàng|Giao việc|Xác minh để gửi yêu cầu|Tiến độ|Đăng ký sự kiện|Đăng|Bình luận|Lưu|Mới nhất|Phổ biến|Lọc", "th": "หน้าแรก|ชุมชน|เครื่องมือ AI|ผู้ขาย|กิจกรรม|งาน|เข้าสู่ระบบ|ค้นหาสินค้าในอี้อู|ค้นหาผู้ขาย|หมวดหมู่|ของเล่น|เครื่องประดับ|กระเป๋า|ค้นหาเครื่องมือ AI|ดูงาน|ดูชุมชน|เปิดร้าน|WeChat ทีมงาน|ชื่อร้าน แผงค้า หรือสินค้า|ค้นหา|บัญชี|ทั้งหมด|Yiwu AI Circle|รายการงาน|สินค้าในร้าน|ไม่พบสินค้า|ลงสินค้า|ดูคำสั่งซื้อ|มอบหมายงาน|ยืนยันตัวตนเพื่อส่งคำขอ|ความคืบหน้า|ลงทะเบียนกิจกรรม|โพสต์|แสดงความคิดเห็น|บันทึก|ล่าสุด|ยอดนิยม|กรอง", "id": "Beranda|Komunitas|Alat AI|Pemasok|Acara|Proyek|Masuk|Cari produk di Yiwu|Cari pemasok|Kategori|Mainan|Aksesori|Tas|Cari alat AI|Lihat proyek|Jelajahi komunitas|Buka toko|WeChat admin|Nama toko, kios, produk|Cari|Akun|Semua|Yiwu AI Circle|Daftar proyek|Produk toko|Produk tidak ditemukan|Tambah produk|Lihat pesanan|Bagikan proyek|Verifikasi untuk mengajukan|Progres saya|Daftar acara|Kirim|Komentar|Simpan|Terbaru|Populer|Filter", "ms": "Utama|Komuniti|Alat AI|Pembekal|Acara|Tugasan|Log masuk|Cari produk di Yiwu|Cari pembekal|Kategori|Mainan|Aksesori|Beg|Cari alat AI|Lihat tugasan|Teroka komuniti|Buka kedai|WeChat pentadbir|Nama kedai, gerai, produk|Cari|Akaun|Semua|Yiwu AI Circle|Senarai tugasan|Produk kedai|Tiada produk sepadan|Tambah produk|Lihat pesanan|Agih tugasan|Sahkan untuk memohon|Kemajuan saya|Daftar acara|Terbitkan|Komen|Simpan|Terkini|Popular|Tapis", "hi": "होम|समुदाय|AI टूल|आपूर्तिकर्ता|कार्यक्रम|काम|लॉग इन|यीवू में उत्पाद खोजें|आपूर्तिकर्ता खोजें|श्रेणी|खिलौने|आभूषण|बैग|AI टूल खोजें|काम देखें|समुदाय देखें|दुकान खोलें|टीम का WeChat|दुकान, स्टॉल या उत्पाद|खोजें|खाता|सभी|Yiwu AI Circle|काम की सूची|दुकान के उत्पाद|कोई उत्पाद नहीं मिला|उत्पाद जोड़ें|ऑर्डर देखें|काम सौंपें|सत्यापन के बाद अनुरोध करें|मेरी प्रगति|कार्यक्रम पंजीकरण|पोस्ट करें|टिप्पणी|सहेजें|नवीनतम|लोकप्रिय|फ़िल्टर", "tr": "Ana sayfa|Topluluk|AI araçları|Tedarikçiler|Etkinlikler|İşler|Giriş|Yiwu’da ürün bulun|Tedarikçi bul|Kategoriler|Oyuncak|Aksesuar|Çanta|AI araçları bul|İşlere göz at|Topluluğu keşfet|Mağaza aç|WeChat desteği|Mağaza, stant veya ürün|Ara|Hesabım|Tümü|Yiwu AI Circle|İş ilanları|Ürünler|Ürün bulunamadı|Ürün ekle|Siparişler|İş ata|Talep için doğrula|İlerleme|Etkinliğe katıl|Yayınla|Yorum|Kaydet|En yeni|Popüler|Filtrele", "de": "Startseite|Community|KI-Tools|Anbieter|Events|Aufträge|Anmelden|Produkte aus Yiwu entdecken|Anbieter finden|Kategorien|Spielzeug|Schmuck|Taschen|KI-Tools finden|Aufträge ansehen|Zur Community|Shop eröffnen|WeChat-Kontakt|Shop, Stand oder Produkt|Suchen|Profil|Alle|Yiwu AI Circle|Aufträge|Produkte|Keine passenden Produkte|Produkt einstellen|Bestellungen|Auftrag vergeben|Vor Anfrage verifizieren|Fortschritt|Anmeldung|Posten|Kommentar|Speichern|Neueste|Beliebt|Filtern", "it": "Home|Comunità|Strumenti IA|Fornitori|Eventi|Incarichi|Accedi|Scopri i prodotti di Yiwu|Trova fornitori|Categorie|Giocattoli|Accessori|Borse|Trova strumenti IA|Vedi incarichi|Esplora la comunità|Apri un negozio|WeChat del team|Negozio, stand o prodotto|Cerca|Profilo|Tutti|Yiwu AI Circle|Incarichi|Prodotti|Nessun prodotto trovato|Aggiungi prodotto|Vedi ordini|Assegna incarico|Verifica per inviare|Avanzamento|Iscrizione|Pubblica|Commenta|Salva|Recenti|Popolari|Filtra", "nl": "Home|Community|AI-tools|Leveranciers|Evenementen|Opdrachten|Inloggen|Ontdek producten uit Yiwu|Zoek leveranciers|Categorieën|Speelgoed|Sieraden|Tassen|Zoek AI-tools|Bekijk opdrachten|Naar de community|Winkel openen|WeChat van het team|Winkel, kraam of product|Zoeken|Profiel|Alles|Yiwu AI Circle|Opdrachten|Producten|Geen producten gevonden|Product toevoegen|Bestellingen|Opdracht plaatsen|Verifieer voor aanvraag|Voortgang|Aanmelden|Plaatsen|Reactie|Opslaan|Nieuwste|Populair|Filteren", "pl": "Start|Społeczność|Narzędzia AI|Dostawcy|Wydarzenia|Zlecenia|Zaloguj|Odkryj produkty z Yiwu|Znajdź dostawcę|Kategorie|Zabawki|Biżuteria|Torby|Znajdź narzędzia AI|Zobacz zlecenia|Odwiedź społeczność|Otwórz sklep|WeChat zespołu|Sklep, stoisko lub produkt|Szukaj|Profil|Wszystkie|Yiwu AI Circle|Zlecenia|Produkty|Brak pasujących produktów|Dodaj produkt|Zobacz zamówienia|Przydziel zlecenie|Zweryfikuj konto|Moje postępy|Zapisy|Opublikuj|Komentarz|Zapisz|Najnowsze|Popularne|Filtruj"});
function change(k){
 if(k===code){dialog.close();return}

 localStorage.setItem(key,k);
 localStorage.setItem("ywai.language",k==="en"?"en":"zh-CN");
 if(shop){
   const path=location.pathname.replace(/^\/en\//,"/");
   location.assign((k==="en"?"/en":"")+path+location.search+location.hash);
 }else location.reload();
}
const dialog=document.createElement("dialog");
dialog.id="worldLanguages";dialog.dir="ltr";dialog.setAttribute("aria-label","语言 / Language");
dialog.innerHTML='<div><strong>语言 · Language</strong><button type="button" aria-label="Close">×</button></div><section></section>';
dialog.querySelector("button").onclick=()=>dialog.close();
dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
for(const [k,title] of Object.entries(langs)){
 const opt=document.createElement("button");opt.type="button";opt.textContent=title;opt.lang=k;opt.title=k.toUpperCase();opt.dir="auto";opt.dataset.locale=k;
 opt.setAttribute("aria-pressed",String(code===k));opt.onclick=()=>change(k);
 dialog.querySelector("section").append(opt);
}
function start(){
 document.body.append(dialog);
 let btn=document.querySelector("[data-language-toggle]");
 if(!btn){
   btn=document.createElement("button");btn.type="button";btn.className="language-toggle";
   if(shop&&document.querySelector("nav a:last-child"))document.querySelector("nav a:last-child").replaceWith(btn);
   else {btn.classList.add("worldFloating");document.body.append(btn)}
 }
 const caption=()=>{
   btn.textContent=(code==="zh"?"中文":code.toUpperCase())+" ▾";
   btn.title=langs[code]+" · Language";btn.setAttribute("aria-label",btn.title);btn.setAttribute("aria-haspopup","dialog");
 };
 caption();btn.id="worldBtn";
 btn.addEventListener("click",e=>{e.preventDefault();e.stopImmediatePropagation();dialog.showModal();const selected=dialog.querySelector('[aria-pressed=true]');selected.focus({preventScroll:true});selected.scrollIntoView({block:"nearest"})},true);
 document.addEventListener("ywai:languagechange",caption);
 if(!extra)return;
 doc.lang=code;doc.dir=["ar","fa"].includes(code)?"rtl":"ltr";doc.dataset.world=code;
 const dict=new Map(labels.zh.split("|").map((z,i)=>[z,labels[code].split("|")[i]]));
 dict.set("AI工具",dict.get("AI 工具"));dict.set("义乌 AI 圈","Yiwu AI Circle");
 const ignore="script,style,noscript,svg,code,pre,textarea,input,select,option,[contenteditable],#worldBtn,#worldLanguages,[translate=no],[lang=en],[data-user-menu],.avatar,.user-menu,#pName,#pContact,#shopPanel,[data-community-author],.post__who,.cmt b,.orders-mine-section,.orders-modal,.pedit,.modal,dialog,[hidden],[data-wx] output,[data-copy],a[href^='tel:'],a[href^='mailto:']";
 const accountLabels=({"ja": "マイページ|投稿する|自分の投稿|ログアウト", "ko": "내 프로필|글쓰기|내 게시물|로그아웃", "vi": "Hồ sơ|Viết bài|Bài của tôi|Đăng xuất", "th": "โปรไฟล์|เขียนโพสต์|โพสต์ของฉัน|ออกจากระบบ", "id": "Profil saya|Buat postingan|Postingan saya|Keluar", "ms": "Profil saya|Tulis siaran|Siaran saya|Log keluar", "hi": "मेरी प्रोफ़ाइल|पोस्ट लिखें|मेरी पोस्ट|लॉग आउट", "tr": "Profilim|Gönderi yaz|Gönderilerim|Çıkış", "de": "Mein Profil|Beitrag erstellen|Meine Beiträge|Abmelden", "it": "Il mio profilo|Scrivi un post|I miei post|Esci", "nl": "Mijn profiel|Bericht plaatsen|Mijn berichten|Uitloggen", "pl": "Mój profil|Dodaj post|Moje wpisy|Wyloguj", "es": "Mi perfil|Publicar|Mis publicaciones|Cerrar sesión", "fr": "Mon profil|Publier|Mes publications|Déconnexion", "pt": "Meu perfil|Publicar|Minhas publicações|Sair", "ru": "Мой профиль|Написать пост|Мои публикации|Выйти", "ar": "ملفي الشخصي|إنشاء منشور|منشوراتي|تسجيل الخروج", "fa": "نمایه من|ارسال پست|پست‌های من|خروج"})[code].split("|");
 const originals=["我的主页","去发一条","我的帖子","退出登录"];
 function account(){
   for(const el of document.querySelectorAll("[data-user-menu] [role=menuitem]")){
     for(const n of el.childNodes)if(n.nodeType===3){
       const i=originals.indexOf(n.nodeValue.trim());
       if(i>=0)n.nodeValue=n.nodeValue.replace(originals[i],accountLabels[i]);
     }
   }
 }
 account();
 const done=new WeakMap(),waiting=new Map(),local=new Map();
 function write(n,src,dst){
   if(!n.isConnected||n.nodeValue.trim()!==src)return;
   const value=n.nodeValue.replace(src,()=>dst);
   done.set(n,value);if(value!==n.nodeValue)n.nodeValue=value;
 }
 function scan(n){
   if(!n.parentElement||n.parentElement.closest(ignore)||done.get(n)===n.nodeValue)return;
   const s=n.nodeValue.trim();
   if(!s||s.length>1200||/^YIWU\s*\/\s*AI CIRCLE$/i.test(s))return;
   if(dict.has(s)||local.has(s))return write(n,s,dict.get(s)||local.get(s));
   if(!/[一-鿿]/.test(s)&&!(n.parentElement.closest('[data-community-text],.detail,.finder')&&/[a-z]{3}/i.test(s)))return;
   if(/https?:|@|\d{7}|微信号已复制/.test(s)||n.parentElement.closest("form:not(.finder form):not(.search),[data-mine-list],#pAbout,.auth__panel"))return;
   if(!waiting.has(s))waiting.set(s,new Set());
   waiting.get(s).add(n);
 }
 function walk(node){
   if(node.nodeType===3)return scan(node);
   if(node.nodeType!==1||node.closest(ignore))return;
   const it=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
   while(it.nextNode())scan(it.currentNode);
 }
 let busy=false,ready=false;
 async function run(){
   if(!ready||busy||!waiting.size)return;
   busy=true;
   const texts=[];let count=0;
   for(const src of waiting.keys()){
     if(texts.length>=36||count+src.length>2800)break;
     texts.push(src);count+=src.length;
   }
   function finish(out){
     texts.forEach((s,i)=>{
       const v=out?.text?.[i]||s;
       local.set(s,v);
       for(const n of waiting.get(s))write(n,s,v);
       waiting.delete(s);
     });
     busy=false;setTimeout(run,30);
   }
   try{window.translate.request.translateText({from:"chinese_simplified",to:code,texts},finish,()=>finish(null))}
   catch{finish(null)}
 }
 walk(document.body);
 document.querySelectorAll("input[placeholder]").forEach(n=>{if(dict.has(n.placeholder))n.placeholder=dict.get(n.placeholder)});
 new MutationObserver(rs=>{
   for(const r of rs)if(r.type==="attributes"){
     if(!r.target.hidden){
       if(r.target.matches("[data-user-menu]"))account();
       walk(r.target);
     }
   }else if(r.type==="characterData")scan(r.target);else r.addedNodes.forEach(walk);
   run();
 }).observe(document.body,{childList:true,subtree:true,characterData:true,attributeFilter:["hidden"]});
 const script=document.createElement("script");
 script.src="/assets/js/translate-4.js?v=400";
 script.onload=()=>{
   const tr=window.translate;
   tr.request.post=async(url,p,ok,fail)=>{
     if(!p.text||p.to!==code)return fail?.();
     let result;
     try{
       const r=await fetch("/api/languages/translate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({to:code,texts:JSON.parse(decodeURIComponent(p.text))})});
       result=await r.json();if(!result.ok)throw Error();
     }catch{fail?.();return}
     ok({result:1,from:p.from,to:code,text:result.texts},p);
   };
   ready=true;run();
 };
 document.head.append(script);
}
document.addEventListener("DOMContentLoaded",start);
})();
