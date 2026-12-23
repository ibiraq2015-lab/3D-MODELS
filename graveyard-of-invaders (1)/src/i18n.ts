import { ARSENAL, ERAS, FIGURES, MISSIONS, TIMELINE, type ArsenalItem, type Era, type Figure, type MissionDef, type TimelineEvent } from './data/content';
import { ARSENAL_AR, ERAS_AR, FIGURES_AR, MISSIONS_AR, STAT_AR, TIMELINE_AR } from './data/ar';

export type Lang = 'en' | 'ar';
let lang: Lang = 'en';
export const getLang = () => lang;

export function setLang(l: Lang) {
  lang = l;
  document.documentElement.lang = l;
  document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr';
}

const AR: Record<string, string> = {
  // ── shell
  'Graveyard of Invaders': 'مقبرة الغزاة', 'War Chronicles · 1980 — 2026': 'سجلات الحرب · 1980 — 2026', 'Bilad al-Rafidayn · The land between two rivers': 'أرض ما بين النهرين', 'Press any key': 'اضغط أي مفتاح',
  'An original game based on real events. Missions are interpretive composites, not simulations. Real people fought, suffered and died in these wars; the perspective shifts from mission to mission and the game takes no side.': 'لعبة أصلية مستوحاة من أحداث حقيقية. المهمات تصورات مركّبة وليست محاكاة. أناس حقيقيون قاتلوا وعانوا وماتوا في هذه الحروب؛ يتغير المنظور من مهمة إلى أخرى ولا تنحاز اللعبة لأي طرف.',
  Campaign: 'الحملة', Timeline: 'الخط الزمني', Dossiers: 'الملفات', Arsenal: 'الترسانة', Settings: 'الإعدادات',
  'Controls, audio, graphics, difficulty': 'التحكم والصوت والرسوميات والصعوبة', Score: 'النقاط', 'From the timeline': 'من الخط الزمني', Navigate: 'تنقّل', Select: 'اختيار', Back: 'رجوع', 'Mouse + keyboard recommended': 'يُنصح بالفأرة ولوحة المفاتيح',
  'Select a mission · any order': 'اختر مهمة · بأي ترتيب', Mission: 'المهمة', You: 'أنت', 'Open briefing →': 'افتح الإيجاز ←', Best: 'الأفضل', Briefing: 'إيجاز', RECRUIT: 'مستجد', REGULAR: 'نظامي', VETERAN: 'محنّك', Difficulty: 'الصعوبة',
  Date: 'التاريخ', Location: 'الموقع', 'Your role': 'دورك', Unit: 'الوحدة', 'Who was involved · open dossier': 'الشخصيات المعنية · افتح الملف', Objectives: 'الأهداف', Loadout: 'العتاد', Controls: 'التحكم', Deploy: 'انطلق',
  'Click the game view to capture the mouse · Esc to pause': 'انقر داخل اللعبة لالتقاط الفأرة · Esc للإيقاف المؤقت',
  Debrief: 'التقرير', 'Mission complete': 'اكتملت المهمة', 'Mission failed': 'فشلت المهمة', Intercepts: 'الاعتراضات', 'Hostiles down': 'أعداء أُسقطوا', 'Targets destroyed': 'أهداف مدمرة', Accuracy: 'الدقة', Headshots: 'إصابات الرأس', 'Base integrity': 'سلامة القاعدة', Condition: 'الحالة', Time: 'الوقت',
  'What happened next': 'ما حدث بعد ذلك', 'Field notes': 'ملاحظات ميدانية', 'Next mission →': 'المهمة التالية ←', Replay: 'إعادة اللعب', 'Try again': 'حاول مجدداً',
  Options: 'خيارات', Language: 'اللغة', 'Switches every menu, briefing and radio line.': 'يغيّر كل القوائم والإيجازات ونداءات اللاسلكي.', 'Mouse sensitivity': 'حساسية الفأرة', 'Applies to every mission. Also adjustable from the pause menu.': 'تنطبق على كل المهمات، ويمكن تعديلها من قائمة الإيقاف.', 'Master volume': 'مستوى الصوت', 'All sound is synthesised live in your browser.': 'كل الأصوات تُولَّد مباشرة في متصفحك.',
  Graphics: 'الرسوميات', low: 'منخفضة', high: 'عالية', ultra: 'فائقة',
  'High adds reflections, normal maps, soft shadows and bloom. Ultra adds ambient occlusion and 4K shadows for strong GPUs. Choose Low on integrated graphics.': 'العالية تضيف الانعكاسات وتفاصيل السطوح والظلال الناعمة والتوهج. الفائقة تضيف تظليل الزوايا وظلال 4K للبطاقات القوية. اختر المنخفضة للبطاقات المدمجة.',
  'Changes enemy accuracy, damage and numbers.': 'تغيّر دقة العدو وضرره وعدده.', Progress: 'التقدم', 'Clears stars and best scores stored in this browser.': 'يمسح النجوم وأفضل النقاط المحفوظة في هذا المتصفح.', 'Yes, erase': 'نعم، امسح', Cancel: 'إلغاء', 'Reset campaign progress': 'إعادة ضبط تقدم الحملة',
  'Health does not come back on its own: press H to use a stim, and refill stims at crates. Sprint and press C to slide between cover. Out of ammo? Pick up a fallen weapon with E.': 'الصحة لا تعود من تلقاء نفسها: اضغط H لاستخدام المحقنة، وأعد ملء المحاقن من الصناديق. اركض ثم اضغط C للانزلاق بين السواتر. نفدت ذخيرتك؟ التقط سلاحاً ساقطاً بالمفتاح E.',
  'Stay below 500 ft to avoid SAM launches, or climb high above them with SPACE. When the warning sounds, dump flares (X) and brake-turn with S. Keep the ring on a target until SHOOT appears, then press F.': 'ابقَ دون 500 قدم لتتجنب الصواريخ، أو اصعد عالياً فوقها بالمسافة. عند الإنذار أطلق الشعلات (X) وانعطف بحدة مع الكبح (S). أبقِ الحلقة على الهدف حتى تظهر «أطلق» ثم اضغط F.',
  'Keep moving — a tank at speed is far harder to hit. Use smoke (Q) when several guns have your range, and let the green ring finish before you fire again.': 'واصل الحركة، فالدبابة المسرعة أصعب إصابة بكثير. استخدم الدخان (Q) عندما تستهدفك عدة مدافع، وانتظر اكتمال الحلقة الخضراء قبل الرمي مجدداً.',
  'Aim at the green LEAD circle, not the target box. Fire in bursts so the barrel never overheats, and save interceptors (F) for drones about to dive.': 'سدّد على دائرة التسديد الخضراء لا على مربع الهدف. ارمِ رشقات كي لا تسخن السبطانة، واحتفظ بالصواريخ الاعتراضية (F) للمسيّرات الموشكة على الانقضاض.',
  'Model credits': 'حقوق النماذج', '3D models used under CC BY 4.0. Each was modified for this game.': 'نماذج ثلاثية الأبعاد مستخدمة برخصة CC BY 4.0، وعُدّل كل منها لهذه اللعبة.', 'Loading models…': 'جارٍ تحميل النماذج…',
  // ── archive
  'Iraq · 1980 — 2026': 'العراق · 1980 — 2026', '← → step through events': '← → للتنقل بين الأحداث', Conflict: 'نزاع', Politics: 'سياسة', Atrocity: 'فظاعة', Diplomacy: 'دبلوماسية', Uprising: 'انتفاضة', 'Play this mission →': 'العب هذه المهمة ←', '‹ Prev': '› السابق', 'Next ›': 'التالي ‹', '◆ Playable': '◆ قابلة للعب',
  'Search name or role': 'ابحث بالاسم أو المنصب', All: 'الكل', Iraq: 'العراق', Kurdistan: 'كردستان', 'United States': 'الولايات المتحدة', Iran: 'إيران', 'United Kingdom': 'المملكة المتحدة', 'Non-state': 'جماعات مسلحة', International: 'دولي',
  'Head of state': 'رئيس دولة أو حكومة', Politician: 'سياسي', Military: 'عسكري', Cleric: 'رجل دين', Militant: 'مسلّح', Diplomat: 'دبلوماسي', 'No dossier matches that search.': 'لا يوجد ملف يطابق البحث.', Role: 'المنصب', Active: 'الفترة', 'Appears in the briefing for': 'يظهر في إيجاز',
  'Dossiers are short factual summaries for context. No real person is depicted or playable in any mission.': 'الملفات ملخصات واقعية موجزة لتوضيح السياق. لا يُجسَّد أي شخص حقيقي في المهمات ولا يمكن اللعب به.',
  'Aircraft & vehicles · drag to rotate · scroll to zoom': 'طائرات وآليات · اسحب للتدوير · مرر للتقريب', '3D preview unavailable in this browser.': 'العرض ثلاثي الأبعاد غير متاح في هذا المتصفح.', 'Stylised model · not to scale': 'نموذج مبسّط · ليس بالمقياس الحقيقي', Origin: 'المنشأ', 'In Iraq': 'في العراق',
  // ── game shell
  '3D could not start': 'تعذر تشغيل العرض ثلاثي الأبعاد', 'Your browser was unable to create a WebGL context. Try enabling hardware acceleration, or lower the graphics quality in Settings.': 'تعذر على متصفحك تشغيل WebGL. جرّب تفعيل تسريع العتاد أو خفض جودة الرسوميات من الإعدادات.', 'Back to campaign': 'العودة إلى الحملة', 'CLICK TO CAPTURE MOUSE': 'انقر لالتقاط الفأرة',
  'Base lost': 'سقطت القاعدة', 'Killed in action': 'قُتلت في المعركة', 'Vehicle destroyed': 'دُمرت الآلية', 'Aircraft lost': 'فُقدت الطائرة', Paused: 'إيقاف مؤقت', TIME: 'الوقت', SCORE: 'النقاط', Resume: 'متابعة', 'Restart mission': 'إعادة المهمة', 'Abort to campaign': 'الانسحاب إلى الحملة', Pause: 'إيقاف مؤقت', Objective: 'الهدف', OBJECTIVE: 'الهدف',
  // ── controls
  Move: 'الحركة', Look: 'النظر', Fire: 'إطلاق النار', 'Aim down sights': 'التسديد', Sprint: 'الركض', Crouch: 'الانحناء', Slide: 'الانزلاق', Jump: 'القفز', Reload: 'إعادة التلقيم', 'Switch weapon': 'تبديل السلاح', Grenade: 'رمانة', 'Use stim (restores health)': 'محقنة (تستعيد الصحة)', 'Pick up weapon / interact': 'التقاط سلاح / تفاعل', 'Night vision': 'الرؤية الليلية', 'Call air strike on aim point': 'ضربة جوية على نقطة التسديد',
  'Steer — the jet flies to your aim': 'التوجيه: الطائرة تتبع تسديدك', Climb: 'الصعود', Descend: 'الهبوط', 'Turn left / right': 'انعطاف يسار / يمين', Afterburner: 'الحارق اللاحق', 'Air brake · tighter turns': 'كبح هوائي · انعطاف أضيق', Cannon: 'المدفع', 'Fire missile at locked target': 'إطلاق صاروخ على الهدف المقفل', Flares: 'شعلات حرارية',
  'Drive forward / reverse': 'تقدم / رجوع', 'Turn hull': 'تدوير البدن', 'Aim turret': 'توجيه البرج', 'Fire main gun': 'رمي المدفع الرئيسي', 'Coaxial machine gun': 'الرشاش المحوري', 'Gunner sight (zoom)': 'منظار الرامي (تقريب)', 'Thermal sight': 'المنظار الحراري', Smoke: 'دخان', 'Fire cannon — aim at the lead marker': 'رمي المدفع: سدّد على علامة التسديد', 'Launch interceptor at nearest threat': 'إطلاق اعتراضي على أقرب تهديد', 'Zoom optics': 'تقريب المنظار',
  // ── HUD
  km: 'كم', m: 'م',
  HEALTH: 'الصحة', 'BASE INTEGRITY': 'سلامة القاعدة', ARMOUR: 'الدرع', AIRFRAME: 'هيكل الطائرة', LOADING: 'تلقيم', RELOADING: 'إعادة تلقيم', 'NO AMMO — FIND A CRATE': 'نفدت الذخيرة — ابحث عن صندوق أو سلاح', 'USE STIM': 'استخدم المحقنة', 'NO STIMS — FIND A CRATE': 'لا محاقن — ابحث عن صندوق', 'BARREL TEMP': 'حرارة السبطانة', LEAD: 'التسديد', SHOOT: 'أطلق', LOCKING: 'جارٍ الإقفال', 'SPD KT': 'السرعة (عقدة)', THR: 'الدفع', 'ALT FT AGL': 'الارتفاع (قدم)', HDG: 'الاتجاه', 'KM/H': 'كم/س',
  STIM: 'محقنة', GRENADE: 'رمانة', NVG: 'رؤية ليلية', 'NVG ON': 'رؤية ليلية ✓', 'AIR STRIKE': 'ضربة جوية', FLARES: 'شعلات', SMOKE: 'دخان', THERMAL: 'حراري', 'THERMAL ON': 'حراري ✓', INTERCEPTOR: 'اعتراضي', 'COAX 7.62': 'محوري 7.62', AUTO: 'آلي', SEMI: 'فردي', BURST: 'رشقة', BELT: 'شريط', ROCKET: 'قاذف', GUN: 'مدفع', READY: 'جاهز', OVERHEAT: 'سخونة زائدة',
  N: 'ش', NE: 'ش.ق', E: 'ق', SE: 'ج.ق', S: 'ج', SW: 'ج.غ', W: 'غ', NW: 'ش.غ',
  'MISSION COMPLETE': 'اكتملت المهمة', 'E  — RESUPPLY AMMO & STIMS': 'E — تزوّد بالذخيرة والمحاقن', 'HOLD  E  — PLANT CHARGE': 'اضغط مطولاً E — ازرع العبوة',
  'RPG!': 'قاذف!', 'PULL UP': 'ارتفع!', 'DAMAGE CRITICAL': 'أضرار حرجة', 'ARMOUR CRITICAL': 'الدرع في وضع حرج', 'BANDIT ON YOUR SIX': 'طائرة معادية خلفك', 'BARREL OVERHEAT — COOLING': 'السبطانة ساخنة — تبريد', 'BASE INTEGRITY CRITICAL': 'سلامة القاعدة حرجة', 'MISSILE — BREAK!  FLARES [X]': 'صاروخ — ناور! شعلات [X]',
  // ── actors and markers
  Rifleman: 'رامي بندقية', 'RPG gunner': 'رامي قاذف', Marksman: 'قناص', 'RPG team': 'طاقم قاذف', Technical: 'شاحنة مسلحة', Rocket: 'صاروخ', 'Attack drone': 'مسيّرة هجومية', ROCKET_: '', DRONE: 'مسيّرة', BANDIT: 'طائرة معادية', SAM: 'صاروخ', CACHE: 'مخبأ', STRONGHOLD: 'المعقل', 'LINK-UP': 'نقطة الالتحام', ALPHA: 'ألفا', BRAVO: 'برافو', CHARLIE: 'تشارلي',
  'EW RADAR': 'رادار إنذار', 'GCI RADAR': 'رادار توجيه', 'SAM SITE': 'موقع صواريخ', 'AIRCRAFT SHELTER': 'ملجأ طائرات', 'SECTOR OPS CENTRE': 'مركز عمليات القاطع', HANGAR: 'الحظيرة', 'FUEL FARM': 'خزانات الوقود', BARRACKS: 'الثكنات', RADAR: 'الرادار', TOWER: 'البرج', 'FLIGHT LINE': 'ساحة الطائرات',
  SERGEANT: 'العريف', 'SQUAD LEADER': 'آمر الحضيرة', COMMAND: 'القيادة', YOU: 'أنت', JTAC: 'الموجّه الجوي', AWACS: 'أواكس', RWR: 'إنذار الرادار', 'EAGLE 6': 'النسر 6', 'ROGUE 6': 'روغ 6', GUNNER: 'الرامي', TOC: 'مركز العمليات',
  // ── feed
  'Stim collected': 'التقطت محقنة', 'No stims left — find a crate': 'لا محاقن متبقية — ابحث عن صندوق', 'Ammunition and stims resupplied': 'تم التزود بالذخيرة والمحاقن', 'Missile already tracking that target': 'صاروخ يتعقب هذا الهدف بالفعل', 'FOX TWO': 'صاروخ جو-جو انطلق', 'RIFLE — missile away': 'صاروخ أرضي انطلق', 'SPLASH — bandit destroyed': 'إصابة — أُسقطت الطائرة المعادية', 'Smoke deployed': 'أُطلق الدخان', 'Interceptor away': 'انطلق الاعتراضي',
  // ── objectives
  'Hold the trench line': 'اصمد في خط الخنادق', 'Stand to — they come at dusk': 'استعد — سيأتون عند الغروب', 'Take cover — incoming artillery': 'احتمِ — قصف مدفعي قادم', 'Resupply at the ammunition crates (E)': 'تزوّد من صناديق الذخيرة (E)', 'Advance north. Press N for night vision': 'تقدّم شمالاً. اضغط N للرؤية الليلية', 'Destroy the weapons caches': 'دمّر مخابئ السلاح', 'Reach the link-up point': 'صِل إلى نقطة الالتحام', 'North end of the main street': 'الطرف الشمالي للشارع الرئيسي', 'Designate the stronghold': 'علّم المعقل', 'Get eyes on the building at the north end and press F': 'انظر إلى المبنى في الطرف الشمالي واضغط F',
  'Destroy the air-defence network': 'دمّر شبكة الدفاع الجوي', 'Splash the bandits': 'أسقط الطائرات المعادية', 'Destroy the dug-in armour': 'دمّر الدروع المتخندقة', 'Advance east — thermal sight [N]': 'تقدّم — المنظار الحراري [N]', 'Push north on Highway 8': 'تقدّم شمالاً على الطريق 8', 'Phase line 1 ahead': 'الخط المرحلي 1 أمامك', 'Defend the base': 'دافع عن القاعدة', 'Stand by — radar is searching': 'استعد — الرادار يبحث', 'All clear — damage control, reloading interceptors': 'انتهى الخطر — إصلاح الأضرار وإعادة التلقيم',
  // ── banners
  'Infantry advancing across the marsh': 'مشاة يتقدمون عبر الهور', 'They are coming again': 'إنهم قادمون مجدداً', 'Rocket teams among them — watch the smoke trails': 'بينهم رماة قاذفات — راقب خيوط الدخان', 'Everything they have left': 'كل ما تبقى لديهم', 'CACHE DESTROYED': 'دُمر المخبأ', 'BANDITS INBOUND': 'طائرات معادية قادمة', 'Interceptors scrambling — AIM-9 will lock air targets': 'أقلعت الاعتراضيات — AIM-9 يقفل على الأهداف الجوية', 'Field repairs · ammunition cross-levelled': 'إصلاحات ميدانية · إعادة توزيع الذخيرة',
  'Rockets inbound — 107 mm': 'صواريخ قادمة — 107 ملم', 'Rockets and one-way attack drones': 'صواريخ ومسيّرات انتحارية', 'Multiple launch points': 'عدة نقاط إطلاق', 'Two axes of attack': 'محورا هجوم', 'Heavy salvo': 'رشقة كثيفة', 'Everything at once — hold the base': 'كل شيء دفعة واحدة — اصمد',
  // ── results
  'You were killed in action.': 'قُتلت في المعركة.', 'The line held.': 'صمد الخط.', 'Jolan district sector cleared.': 'تم تطهير قاطع حي الجولان.', 'The last stronghold in the sector has fallen.': 'سقط آخر معقل في القاطع.', 'The air-defence sector is blind.': 'قاطع الدفاع الجوي أعمى الآن.', 'Out of ordnance with targets remaining.': 'نفدت الذخيرة وبقيت أهداف.', 'You left the combat area.': 'غادرت منطقة القتال.', 'Aircraft destroyed by enemy fire.': 'دُمرت الطائرة بنيران العدو.', 'Controlled flight into terrain.': 'اصطدمت الطائرة بالأرض.', 'Your tank was knocked out.': 'أُعطبت دبابتك.', 'The line at 73 Easting is broken.': 'كُسر الخط عند 73 شرقاً.', 'The column reached the airport.': 'وصل الرتل إلى المطار.', 'The base is still standing.': 'القاعدة لا تزال صامدة.', 'The base was overwhelmed.': 'انهارت دفاعات القاعدة.',
  // ── radio
  'Here they come! Pick your targets!': 'ها هم قادمون! اختاروا أهدافكم!', 'Second wave! Do not let them reach the wire!': 'الموجة الثانية! لا تدعوهم يصلون إلى الأسلاك!', 'RPGs! Keep your heads down between bursts!': 'قاذفات! اخفضوا رؤوسكم بين الرشقات!', 'Last push! Hold, hold the line!': 'الهجوم الأخير! اصمدوا، اصمدوا!', 'They are pulling back. It is over... for tonight.': 'إنهم ينسحبون. انتهى الأمر... لهذه الليلة.', 'Artillery! Get down! Resupply while you can!': 'مدفعية! انبطحوا! تزودوا بالذخيرة ما دمتم قادرين!',
  'Alpha is clear. Bravo is east — stack up and move.': 'ألفا مؤمَّنة. برافو إلى الشرق — تجمعوا وتحركوا.', 'Contact rear! They are pushing down the main street!': 'اشتباك من الخلف! إنهم يندفعون عبر الشارع الرئيسي!', 'All three strongpoints are down. Link up with the armour to the north.': 'سقطت النقاط الثلاث. التحموا بالدروع شمالاً.', 'Goggles on. Stay off the centre of the street. Alpha is two blocks north.': 'شغّلوا المناظير. ابتعدوا عن وسط الشارع. ألفا على بعد مربعين شمالاً.',
  'All caches destroyed. Coalition aircraft are on station — mark the last stronghold.': 'دُمرت كل المخابئ. طائرات التحالف في الموقع — علّم المعقل الأخير.', 'Good effect. Two more caches in your sector.': 'إصابة جيدة. بقي مخبآن في قاطعك.', 'One left. They know you are coming.': 'بقي واحد. إنهم يعلمون أنك قادم.', 'Charge set! Move, move!': 'العبوة جاهزة! تحركوا، تحركوا!', 'Negative — danger close. Mark a target further out.': 'مرفوض — قريب وخطر. علّم هدفاً أبعد.', 'Stronghold lased. Aircraft inbound — thirty seconds... make that three.': 'المعقل معلَّم بالليزر. الطائرات قادمة — ثلاثون ثانية... بل ثلاث.', 'Target marked. Aircraft rolling in — heads down!': 'عُلّم الهدف. الطائرات تنقض — اخفضوا رؤوسكم!', 'Good hit. Good hit. The stronghold is down.': 'إصابة مباشرة. سقط المعقل.', 'Three caches in this sector. Plant charges, then get clear. Air support is yours to call.': 'ثلاثة مخابئ في هذا القاطع. ازرع العبوات ثم ابتعد. الإسناد الجوي رهن إشارتك.',
  'Their radar picture is collapsing. Three targets left.': 'صورتهم الرادارية تنهار. بقيت ثلاثة أهداف.', 'Bandits airborne! Two fast movers, hot, closing on you. Weapons free.': 'طائرات معادية في الجو! اثنتان سريعتان تقتربان منك. الرمي حر.', 'Cleared hot. Aim with the mouse. SPACE climbs, SHIFT descends, W is afterburner. Hold a target until SHOOT, then press F.': 'مسموح بالرمي. وجّه بالفأرة. المسافة للصعود، Shift للهبوط، W للحارق. ثبّت الهدف حتى تظهر «أطلق» ثم اضغط F.', 'SAM launch! Break and flare — X!': 'إطلاق صاروخ! ناور وأطلق الشعلات — X!', 'Picture clean. Outstanding work. Come home.': 'السماء خالية. عمل رائع. عُد إلى القاعدة.',
  'Contact front! Tanks, direct front! Fire, fire sabot — keep moving east!': 'اشتباك أمامي! دبابات في الأمام! ارمِ — واصل التقدم شرقاً!', 'All Rogue elements — we are rolling. Do not stop for anything. Keep your interval.': 'إلى كل عناصر روغ — نتحرك الآن. لا تتوقفوا لأي شيء. حافظوا على المسافات.', 'Cease fire, cease fire. Nothing left moving out there. Outstanding.': 'أوقفوا الرمي. لم يبقَ شيء يتحرك هناك. ممتاز.', 'Cannot see a thing in this dust. Switch to thermals — N.': 'لا أرى شيئاً في هذا الغبار. انتقل إلى الحراري — N.', 'Phase line one. Overpass ahead — watch the high ground!': 'الخط المرحلي الأول. جسر أمامنا — راقبوا الأعلى!', 'Phase line two. Keep pushing, we are over halfway.': 'الخط المرحلي الثاني. واصلوا، تجاوزنا المنتصف.', 'Last stretch! Airport road is dead ahead!': 'المرحلة الأخيرة! طريق المطار أمامنا مباشرة!', 'We are through! All elements, link up at the airport.': 'اجتزنا! إلى كل العناصر، الالتحام عند المطار.',
  'Incoming, incoming, incoming! Radar has tracks. Engage!': 'قادم، قادم، قادم! الرادار رصد أهدافاً. اشتبك!', 'More tracks. Slow movers in the mix — those are drones.': 'أهداف أخرى. بينها أهداف بطيئة — إنها مسيّرات.', 'They have our range now. Keep that barrel cool.': 'لقد ضبطوا المدى علينا. حافظ على برودة السبطانة.', 'Second launch site just lit up. Watch your flanks.': 'ظهر موقع إطلاق ثانٍ. راقب الأجناب.', 'Large salvo. Use your interceptors.': 'رشقة كبيرة. استخدم الاعتراضيات.', 'This is the big one. All crews, weapons free!': 'هذه هي الكبرى. كل الأطقم، الرمي حر!', 'Gun crew, you are live. Put your crosshair on the lead marker, not the target.': 'طاقم المدفع، أنتم في الخدمة. ضع التصويب على علامة التسديد لا على الهدف.', 'All clear. All clear. Radar shows no further tracks. Good shooting.': 'انتهى الخطر. الرادار لا يرصد أهدافاً أخرى. رمي ممتاز.', 'We are losing the base! All personnel to bunkers!': 'نخسر القاعدة! الجميع إلى الملاجئ!',
};
delete AR.ROCKET_;

/** Live strings with numbers or names inside. Captures are translated too. */
const PATTERNS: [RegExp, (...m: string[]) => string][] = [
  [/^HEADSHOT · (.+)$/, (a) => `إصابة رأس · ${tr(a)}`],
  [/^Squad · (.+) down$/, (a) => `الحضيرة · سقط ${tr(a)}`],
  [/^Platoon · (.+) destroyed$/, (a) => `الفصيل · دُمر ${tr(a)}`],
  [/^(\d+) \/ 10 targets destroyed$/, (a) => `${a} / 10 أهداف مدمرة`],
  [/^(\d+) \/ 10 targets · (\d+) bandits? airborne$/, (a, b) => `${a} / 10 أهداف · طائرات معادية: ${b}`],
  [/^(\d+) \/ 3 destroyed$/, (a) => `دُمر ${a} / 3`],
  [/^Wave (\d+) defeated$/, (a) => `صُدّت الموجة ${a}`],
  [/^IMPACT — (.+) hit$/, (a) => `إصابة — ${tr(a)}`],
  [/^(.+) intercepted · (\d+) m$/, (a, b) => `اعتُرض ${tr(a)} · ${b} م`],
  [/^Picked up (.+)$/, (a) => `التقطت ${a}`],
  [/^E {2}— PICK UP (.+)$/, (a) => `E — التقط ${a}`],
  [/^WAVE (\d+) ?\/ ?(\d+)$/, (a, b) => `الموجة ${a} / ${b}`],
  [/^PHASE LINE (\d+)$/, (a) => `الخط المرحلي ${a}`],
  [/^(.+) SECURED$/, (a) => `تأمين ${tr(a)}`],
  [/^(\d+) of 3 strongpoints cleared$/, (a) => `طُهّرت ${a} من 3 نقاط حصينة`],
  [/^(\d+) of 3$/, (a) => `${a} من 3`],
  [/^Secure strongpoint (.+)$/, (a) => `سيطر على النقطة الحصينة ${tr(a)}`],
  [/^Hostiles at (.+): (\d+)$/, (a, b) => `أعداء عند ${tr(a)}: ${b}`],
  [/^Hostiles in the open: (\d+)$/, (a) => `أعداء في العراء: ${a}`],
  [/^(\d+) hostile aircraft remaining$/, (a) => `طائرات معادية متبقية: ${a}`],
  [/^Enemy armour remaining: (\d+) \/ (\d+)$/, (a, b) => `دروع معادية متبقية: ${a} / ${b}`],
  [/^(\d+) m to the airport link-up$/, (a) => `${a} م إلى نقطة الالتحام عند المطار`],
  [/^Tracks: (\d+) {2}· {2}Base integrity (\d+)%$/, (a, b) => `أهداف: ${a} · سلامة القاعدة ${b}%`],
  [/^LEAVING COMBAT AREA — TURN BACK {2}(\d+)$/, (a) => `تغادر منطقة القتال — عُد  ${a}`],
  [/^CHARGE SET — GET CLEAR {2}([\d.]+)$/, (a) => `العبوة جاهزة — ابتعد  ${a}`],
  [/^(.+) down$/, (a) => `سقط ${tr(a)}`],
  [/^(.+) destroyed$/, (a) => `دُمر ${tr(a)}`],
];

const cache = new Map<string, string>();
/** Untranslated strings seen while in Arabic – inspected by tests. */
export const missing = new Set<string>();

export function tr(s: string): string {
  if (lang === 'en' || !s) return s;
  const hit = AR[s] ?? cache.get(s);
  if (hit !== undefined) return hit;
  for (const [re, fn] of PATTERNS) {
    const m = re.exec(s);
    if (m) {
      const out = fn(...m.slice(1));
      if (cache.size > 600) cache.clear();
      cache.set(s, out);
      return out;
    }
  }
  if (/[a-z]{3}/i.test(s)) missing.add(s);
  return s;
}

/* ───────────── localised content ───────────── */

function lazy<T>(en: T, mk: () => T): () => T {
  let ar: T | null = null;
  return () => (lang === 'en' ? en : (ar ??= mk()));
}
const present = (s: string) => s.replace('present', 'حتى الآن');

export const missions = lazy<MissionDef[]>(MISSIONS, () => MISSIONS.map((m) => ({ ...m, ...MISSIONS_AR[m.id], controls: m.controls.map(([k, v]) => [k, tr(v)] as [string, string]) })));
export const eras = lazy<Era[]>(ERAS, () => ERAS.map((e, i) => ({ ...e, title: ERAS_AR[i][0], blurb: ERAS_AR[i][1] })));
export const timeline = lazy<TimelineEvent[]>(TIMELINE, () => TIMELINE.map((e, i) => ({ ...e, date: TIMELINE_AR[i][0], title: TIMELINE_AR[i][1], text: TIMELINE_AR[i][2] })));
export const figures = lazy<Figure[]>(FIGURES, () => FIGURES.map((f) => ({ ...f, name: FIGURES_AR[f.id][0], role: FIGURES_AR[f.id][1], bio: FIGURES_AR[f.id][2], years: present(f.years) })));
export const arsenal = lazy<ArsenalItem[]>(ARSENAL, () =>
  ARSENAL.map((a) => {
    const [name, cls, origin, era, text] = ARSENAL_AR[a.id];
    return { ...a, name, cls, origin, era, text, stats: a.stats.map(([k, v]) => [STAT_AR[k] ?? k, STAT_AR[v] ?? v] as [string, string]) };
  }),
);
