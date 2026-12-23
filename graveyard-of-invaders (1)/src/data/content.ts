import key from '../assets/key.jpg';
import m1 from '../assets/m1.jpg';
import m2 from '../assets/m2.jpg';
import m3 from '../assets/m3.jpg';
import m4 from '../assets/m4.jpg';
import m5 from '../assets/m5.jpg';
import m6 from '../assets/m6.jpg';
import m7 from '../assets/m7.jpg';

export const KEY_ART = key;

export type Mode = 'infantry' | 'flight' | 'tank' | 'aa';

export interface MissionDef {
  id: string;
  num: number;
  year: string;
  date: string;
  title: string;
  operation: string;
  location: string;
  mode: Mode;
  modeLabel: string;
  variant: string;
  role: string;
  unit: string;
  image: string;
  accent: string;
  brief: string[];
  objectives: string[];
  loadout: string[];
  controls: [string, string][];
  aftermath: string;
  figures: string[];
}

const INF_CONTROLS: [string, string][] = [
  ['W A S D', 'Move'],
  ['MOUSE', 'Look'],
  ['L-CLICK', 'Fire'],
  ['R-CLICK', 'Aim down sights'],
  ['SHIFT', 'Sprint'],
  ['C', 'Crouch'],
  ['SHIFT + C', 'Slide'],
  ['SPACE', 'Jump'],
  ['R', 'Reload'],
  ['1 / 2', 'Switch weapon'],
  ['G', 'Grenade'],
  ['H', 'Use stim (restores health)'],
  ['E', 'Pick up weapon / interact'],
];

export const MISSIONS: MissionDef[] = [
  {
    id: 'basra',
    num: 1,
    year: '1987',
    date: 'January 1987',
    title: 'THE LONG WAR',
    operation: 'Siege of Basra · Karbala-5',
    location: 'Fish Lake sector, east of Basra',
    mode: 'infantry',
    modeLabel: 'INFANTRY · TRENCH DEFENCE',
    variant: 'basra',
    role: 'Conscript rifleman',
    unit: 'Iraqi Army, III Corps defensive line',
    image: m1,
    accent: '#e8a33d',
    brief: [
      'Seven years into a war that began with Iraq\'s invasion of Iran in September 1980, the front has turned into trenches, minefields and flooded marshland that recall the Western Front of 1916.',
      'In January 1987 Iran launches Karbala-5, a massive offensive aimed at Basra, Iraq\'s second city. The fighting around the artificial Fish Lake becomes one of the bloodiest battles of the entire war, with tens of thousands of casualties on both sides.',
      'You are a conscript in the earthworks east of the city. Nobody in this trench chose this war. Hold the line until dusk.',
    ],
    objectives: ['Hold the trench line through four assault waves', 'Resupply at the ammunition crates when you run low', 'Survive the artillery'],
    loadout: ['AKM assault rifle', 'PKM machine gun', 'RGD-5 grenades ×4'],
    controls: INF_CONTROLS,
    aftermath:
      'Basra did not fall. The war ground on for another nineteen months until both sides accepted UN Security Council Resolution 598; the ceasefire took effect on 20 August 1988. The borders were unchanged. Estimates of the dead range from several hundred thousand to a million. Iraq emerged heavily indebted — a pressure that fed directly into the invasion of Kuwait two years later.',
    figures: ['saddam', 'khomeini', 'khairallah', 'reagan'],
  },
  {
    id: 'storm',
    num: 2,
    year: '1991',
    date: '17 January 1991 · 03:10',
    title: 'OPENING NIGHT',
    operation: 'Operation Desert Storm · Air Campaign',
    location: 'Air-defence sector, western Iraq',
    mode: 'flight',
    modeLabel: 'AIR STRIKE · F-15E',
    variant: 'storm',
    role: 'Strike pilot',
    unit: 'Coalition air forces (representative sortie)',
    image: m2,
    accent: '#5fd3c6',
    brief: [
      'Iraq invaded Kuwait on 2 August 1990. UN Resolution 678 set a deadline of 15 January 1991 for withdrawal. It passed.',
      'In the early hours of 17 January a coalition of more than thirty nations begins the air campaign. The first objective is to blind KARI, Iraq\'s integrated air-defence network: early-warning radars, SAM batteries, and the sector operations centres that tie them together.',
      'This sortie is a representative composite of the opening night\'s strikes. Fly low to mask from radar, break the network, and bring the jet home.',
    ],
    objectives: ['Destroy all radar, SAM and command targets', 'Defeat the interceptors that scramble against you', 'Do not hit the ground — stay above the dunes'],
    loadout: ['M61 20 mm cannon', 'AGM-65 air-to-ground missiles', 'AIM-9 air-to-air missiles', 'Flares'],
    controls: [
      ['MOUSE', 'Steer — the jet flies to your aim'],
      ['SPACE', 'Climb'],
      ['SHIFT', 'Descend'],
      ['A / D', 'Turn left / right'],
      ['W', 'Afterburner'],
      ['S', 'Air brake · tighter turns'],
      ['L-CLICK', 'Cannon'],
      ['R-CLICK / F', 'Fire missile at locked target'],
      ['X', 'Flares'],
    ],
    aftermath:
      'The air campaign lasted 43 days and flew roughly 100,000 sorties. It destroyed much of Iraq\'s military infrastructure — and also power plants, bridges and water systems that civilians depended on. On 13 February, a strike on the Amiriyah shelter in Baghdad killed more than 400 civilians. The ground war that followed lasted about one hundred hours.',
    figures: ['bush41', 'schwarzkopf', 'powell', 'saddam', 'tariq'],
  },
  {
    id: 'easting',
    num: 3,
    year: '1991',
    date: '26 February 1991 · 16:07',
    title: '73 EASTING',
    operation: 'Desert Storm · Ground Offensive',
    location: 'Open desert, south-eastern Iraq',
    mode: 'tank',
    modeLabel: 'ARMOUR · M1A1 ABRAMS',
    variant: 'easting',
    role: 'Tank commander',
    unit: 'Eagle Troop, 2nd Armored Cavalry Regiment',
    image: m3,
    accent: '#f0b35a',
    brief: [
      'The coalition ground offensive began on 24 February. VII Corps swings wide through the desert in a "left hook" to strike the Republican Guard from the west.',
      'On the afternoon of the 26th, in a sandstorm that cuts visibility to a few hundred metres, the cavalry scouts of the 2nd ACR run into dug-in tanks of the Tawakalna Division along a map grid line called 73 Easting.',
      'There is no terrain here, only a line on a map. Thermal sights see through the storm. Use them.',
    ],
    objectives: ['Destroy the dug-in armour along the grid line', 'Use the thermal sight (N) to find targets in the storm', 'Keep your tank alive'],
    loadout: ['120 mm M256 smoothbore', '7.62 mm coaxial machine gun', 'Thermal imaging sight', 'Smoke grenade launchers'],
    controls: [
      ['W / S', 'Drive forward / reverse'],
      ['A / D', 'Turn hull'],
      ['MOUSE', 'Aim turret'],
      ['L-CLICK', 'Fire main gun'],
      ['SPACE', 'Coaxial machine gun'],
      ['R-CLICK', 'Gunner sight (zoom)'],
      ['N', 'Thermal sight'],
      ['Q', 'Smoke'],
    ],
    aftermath:
      'The engagement was over in under an hour and became one of the most studied tank battles of the late twentieth century. Two days later a ceasefire was declared. In March, uprisings broke out across the Shia south and the Kurdish north; they were crushed by the government with great loss of life, and Iraq entered twelve years of sanctions and no-fly zones.',
    figures: ['mcmaster', 'schwarzkopf', 'bush41', 'saddam'],
  },
  {
    id: 'thunder',
    num: 4,
    year: '2003',
    date: '5 April 2003 · 06:30',
    title: 'THUNDER RUN',
    operation: 'Invasion of Iraq · Battle of Baghdad',
    location: 'Highway 8, southern Baghdad',
    mode: 'tank',
    modeLabel: 'ARMOUR · URBAN ASSAULT',
    variant: 'thunder',
    role: 'Tank commander',
    unit: 'Task Force 1-64 Armor, 3rd Infantry Division',
    image: m4,
    accent: '#ff8a4c',
    brief: [
      'The invasion began on 20 March 2003. In sixteen days US forces have driven some 500 km from Kuwait to the edge of the capital.',
      'At dawn on 5 April an armoured column rolls north up Highway 8 into Baghdad itself — a reconnaissance in force to test the city\'s defences, then west to link up at the international airport. It will be remembered as the first "Thunder Run".',
      'Expect fire from every overpass, rooftop and side street. Do not stop on the highway.',
    ],
    objectives: ['Fight north along Highway 8 through three phase lines', 'Reach the airport link-up point', 'Keep the tank moving'],
    loadout: ['120 mm M256 smoothbore', '7.62 mm coaxial machine gun', 'Smoke grenade launchers'],
    controls: [
      ['W / S', 'Drive forward / reverse'],
      ['A / D', 'Turn hull'],
      ['MOUSE', 'Aim turret'],
      ['L-CLICK', 'Fire main gun'],
      ['SPACE', 'Coaxial machine gun'],
      ['R-CLICK', 'Gunner sight (zoom)'],
      ['Q', 'Smoke'],
    ],
    aftermath:
      'A second Thunder Run on 7 April drove into the government district and stayed. On 9 April the statue in Firdos Square came down. No weapons of mass destruction — the stated reason for the war — were ever found. In May the Coalition Provisional Authority dissolved the army and barred senior Ba\'ath members from public life; within months an insurgency was under way.',
    figures: ['bush43', 'rumsfeld', 'franks', 'blair', 'saddam', 'bremer'],
  },
  {
    id: 'fallujah',
    num: 5,
    year: '2004',
    date: 'November 2004 · 02:40',
    title: 'PHANTOM FURY',
    operation: 'Second Battle of Fallujah · Al-Fajr',
    location: 'Jolan district, Fallujah',
    mode: 'infantry',
    modeLabel: 'INFANTRY · NIGHT URBAN',
    variant: 'fallujah',
    role: 'Rifleman',
    unit: 'US Marine rifle squad, with Iraqi forces',
    image: m5,
    accent: '#7dff8a',
    brief: [
      'By autumn 2004 Fallujah, west of Baghdad, is held by insurgent groups including Abu Musab al-Zarqawi\'s network. A first assault in April was called off.',
      'On 7 November, after most civilians have been told to leave, US Marines, soldiers, British support units and Iraqi forces attack from the north. What follows is the heaviest urban combat US forces have seen since Hue in 1968: house to house, block by block.',
      'You move at night. Night vision is your advantage. Clear the three strongpoints and reach the link-up.',
    ],
    objectives: ['Secure strongpoints ALPHA, BRAVO and CHARLIE', 'Use night vision (N) in the dark streets', 'Reach the link-up point at the northern edge'],
    loadout: ['M16A4 rifle (3-round burst)', 'M1014 combat shotgun', 'M67 grenades ×4', 'AN/PVS-14 night vision'],
    controls: [...INF_CONTROLS, ['N', 'Night vision']],
    aftermath:
      'The battle lasted until late December. Around a hundred coalition troops and well over a thousand insurgents were killed; civilian deaths are estimated in the hundreds, and much of the city was left in ruins. Zarqawi was not there. Fallujah would be fought over again — it fell to ISIS in January 2014 and was retaken in June 2016.',
    figures: ['allawi', 'zarqawi', 'mattis', 'bush43', 'sadr'],
  },
  {
    id: 'mosul',
    num: 6,
    year: '2017',
    date: 'June 2017 · 11:15',
    title: 'THE OLD CITY',
    operation: 'Battle of Mosul · Qadimun Ya Naynawa',
    location: 'Old City, west Mosul',
    mode: 'infantry',
    modeLabel: 'INFANTRY · AIR SUPPORT',
    variant: 'mosul',
    role: 'Assault trooper',
    unit: 'Iraqi Counter-Terrorism Service · Golden Division',
    image: m6,
    accent: '#ffd34d',
    brief: [
      'ISIS seized Mosul in June 2014, and from its al-Nuri mosque declared a so-called caliphate. Three years later Iraqi forces are fighting to take the city back.',
      'The operation began in October 2016. East Mosul was cleared by January. Now the fight has reached the Old City on the west bank of the Tigris: alleys too narrow for vehicles, tens of thousands of trapped civilians, and an enemy with nowhere left to go.',
      'You are with the Counter-Terrorism Service, the black-clad spearhead of the campaign. Destroy the weapons caches and mark the last stronghold for coalition aircraft.',
    ],
    objectives: ['Plant charges on three weapons caches', 'Call air support (F) on enemy positions', 'Laser-designate the stronghold for the final strike'],
    loadout: ['M4A1 carbine with optic', 'M249 light machine gun', 'M67 grenades ×4', 'Laser designator · coalition air support'],
    controls: [...INF_CONTROLS, ['F', 'Call air strike on aim point']],
    aftermath:
      'Prime Minister Haider al-Abadi declared Mosul liberated on 10 July 2017, and victory over ISIS in Iraq that December. The nine-month battle killed thousands of civilians and left the Old City and the al-Nuri mosque in ruins; rebuilding continues. The Counter-Terrorism Service took some of the heaviest losses of any unit in the campaign.',
    figures: ['abadi', 'saadi', 'baghdadi', 'sistani', 'obama', 'soleimani'],
  },
  {
    id: 'watch',
    num: 7,
    year: '2020–24',
    date: 'Night shift · 2020 – 2024',
    title: 'NIGHT WATCH',
    operation: 'Base defence · Counter-rocket & counter-drone',
    location: 'Ain al-Asad Air Base, Anbar',
    mode: 'aa',
    modeLabel: 'AIR DEFENCE · C-RAM',
    variant: 'watch',
    role: 'Air-defence gunner',
    unit: 'Coalition base defence detachment',
    image: m7,
    accent: '#ff5d5d',
    brief: [
      'On 3 January 2020 a US drone strike at Baghdad airport killed Iranian general Qasem Soleimani and Iraqi militia leader Abu Mahdi al-Muhandis. Five nights later Iran fired ballistic missiles at Ain al-Asad — a strike no gun system on the base could have stopped.',
      'In the years that follow, the base is targeted again and again by smaller weapons: 107 mm and 122 mm rockets, and one-way attack drones launched by armed groups. From October 2023 the attacks come in waves.',
      'You are on the gun. Radar gives you seconds. Lead the target and keep the base standing.',
    ],
    objectives: ['Shoot down incoming rockets and attack drones', 'Keep base integrity above zero through six waves', 'Manage barrel heat — do not overheat the gun'],
    loadout: ['20 mm M61 rotary cannon (C-RAM)', 'Short-range interceptor missiles', 'Fire-control radar with lead computing'],
    controls: [
      ['MOUSE', 'Aim turret'],
      ['L-CLICK', 'Fire cannon — aim at the lead marker'],
      ['R-CLICK / F', 'Launch interceptor at nearest threat'],
      ['SHIFT', 'Zoom optics'],
    ],
    aftermath:
      'In September 2024 Baghdad and Washington agreed to wind down the coalition mission. Coalition forces left Ain al-Asad and Baghdad in 2025, and the last troops departed the Kurdistan Region in September 2026, leaving only embassy protection. After forty-six years of war, sanctions, invasion and insurgency, the question of who holds the weapons inside Iraq is — for the first time in a generation — one for Iraqis alone.',
    figures: ['soleimani', 'muhandis', 'trump', 'biden', 'kadhimi', 'sudani'],
  },
];

/* ───────────────────────── TIMELINE ───────────────────────── */

export interface Era {
  id: string;
  from: number;
  to: number;
  title: string;
  blurb: string;
}

export const ERAS: Era[] = [
  { id: 'iraniraq', from: 1980, to: 1988, title: 'The Eight-Year War', blurb: 'Iraq invades Iran. A war of trenches, cities and tankers that ends where it began.' },
  { id: 'gulf', from: 1990, to: 1991, title: 'Kuwait & Desert Storm', blurb: 'Invasion, ultimatum, a 43-day air war and a 100-hour ground war.' },
  { id: 'sanctions', from: 1992, to: 2002, title: 'Sanctions & No-Fly Zones', blurb: 'Uprisings crushed, inspectors, embargo, and a low-level air war.' },
  { id: 'invasion', from: 2003, to: 2011, title: 'Invasion & Insurgency', blurb: 'Regime change, occupation, sectarian civil war, the surge and withdrawal.' },
  { id: 'isis', from: 2012, to: 2017, title: 'The War Against ISIS', blurb: 'A third of the country lost — and retaken city by city.' },
  { id: 'now', from: 2018, to: 2026, title: 'Protest, Proxies, Sovereignty', blurb: 'A protest generation, a shadow war on Iraqi soil, and the end of the coalition.' },
];

export type Tag = 'war' | 'politics' | 'atrocity' | 'diplomacy' | 'uprising';

export interface TimelineEvent {
  y: number;
  date: string;
  title: string;
  text: string;
  tag: Tag;
  mission?: string;
}

export const TIMELINE: TimelineEvent[] = [
  { y: 1980, date: '22 Sep 1980', title: 'Iraq invades Iran', tag: 'war', text: 'Days after renouncing the 1975 Algiers Agreement on the Shatt al-Arab waterway, Iraq launches air strikes and a ground invasion of Iran. Baghdad expects a short war. It lasts eight years.' },
  { y: 1981, date: '7 Jun 1981', title: 'Osirak reactor destroyed', tag: 'war', text: 'Israeli aircraft bomb the French-built Osirak (Tammuz) nuclear reactor south-east of Baghdad before it becomes operational.' },
  { y: 1982, date: 'May – Jul 1982', title: 'The tide turns', tag: 'war', text: 'Iran retakes Khorramshahr and Iraq pulls back to the border. Iran decides to carry the war into Iraq, opening years of offensives toward Basra.' },
  { y: 1982, date: 'Jul 1982', title: 'Dujail', tag: 'atrocity', text: 'After a failed assassination attempt on Saddam Hussein in the town of Dujail, residents are rounded up; 148 are later executed. It is the case for which he will be tried and hanged in 2006.' },
  { y: 1984, date: '1984', title: 'Marshes and tankers', tag: 'war', text: 'Iran seizes the oil-rich Majnoon Islands in the Battle of the Marshes. Both sides step up attacks on shipping in the Gulf — the "Tanker War". The US and Iraq restore diplomatic relations in November.' },
  { y: 1986, date: 'Feb 1986', title: 'Iran takes al-Faw', tag: 'war', text: 'In a surprise amphibious assault Iranian forces capture the al-Faw peninsula, cutting Iraq off from the Gulf and threatening Basra.' },
  { y: 1987, date: 'Jan – Feb 1987', title: 'Siege of Basra', tag: 'war', mission: 'basra', text: 'Operation Karbala-5: Iran\'s largest push toward Basra stalls in the defences around Fish Lake after weeks of fighting and enormous casualties on both sides.' },
  { y: 1987, date: '17 May 1987', title: 'USS Stark', tag: 'war', text: 'An Iraqi aircraft hits the US frigate Stark with two Exocet missiles in the Gulf, killing 37 sailors. Iraq calls it an accident and apologises.' },
  { y: 1988, date: 'Feb – Sep 1988', title: 'The Anfal campaign', tag: 'atrocity', text: 'Government forces under Ali Hassan al-Majid carry out a campaign of destruction and mass killing against Kurdish villages in the north. Tens of thousands die; courts in Iraq and abroad later recognise it as genocide.' },
  { y: 1988, date: '16 Mar 1988', title: 'Halabja', tag: 'atrocity', text: 'Iraqi aircraft attack the Kurdish town of Halabja with chemical weapons. Around 5,000 people, most of them civilians, are killed in a single afternoon.' },
  { y: 1988, date: '20 Aug 1988', title: 'Ceasefire', tag: 'diplomacy', text: 'After Iraq retakes al-Faw in April and Iran accepts UN Resolution 598 in July, the guns fall silent. The border is where it was in 1980.' },
  { y: 1990, date: '2 Aug 1990', title: 'Invasion of Kuwait', tag: 'war', text: 'Burdened by war debt and disputes over oil, Iraq invades and annexes Kuwait. Within days the UN imposes a comprehensive trade embargo under Resolution 661.' },
  { y: 1990, date: '29 Nov 1990', title: 'Resolution 678', tag: 'diplomacy', text: 'The Security Council authorises "all necessary means" if Iraq has not withdrawn from Kuwait by 15 January 1991.' },
  { y: 1991, date: '17 Jan 1991', title: 'Desert Storm begins', tag: 'war', mission: 'storm', text: 'The coalition air campaign opens with strikes on air defences, command centres and infrastructure across Iraq and Kuwait.' },
  { y: 1991, date: '13 Feb 1991', title: 'Amiriyah shelter', tag: 'atrocity', text: 'Two precision bombs hit a public air-raid shelter in Baghdad\'s Amiriyah district, killing more than 400 civilians. The coalition says it believed the site was a command bunker.' },
  { y: 1991, date: '24 – 28 Feb 1991', title: 'The hundred-hour war', tag: 'war', mission: 'easting', text: 'The ground offensive liberates Kuwait in four days. Armoured clashes such as 73 Easting and Medina Ridge destroy Republican Guard formations; retreating columns are bombed on the road north of Kuwait City.' },
  { y: 1991, date: 'Mar 1991', title: 'The uprisings', tag: 'uprising', text: 'Revolts sweep the Shia south and the Kurdish north. With no outside support, they are suppressed within weeks; tens of thousands are killed and over a million Kurds flee toward the borders.' },
  { y: 1991, date: 'Apr 1991', title: 'Ceasefire terms and safe haven', tag: 'diplomacy', text: 'Resolution 687 requires Iraq to give up weapons of mass destruction under UN inspection. A no-fly zone in the north shelters what becomes the autonomous Kurdistan Region.' },
  { y: 1992, date: 'Aug 1992', title: 'Southern no-fly zone', tag: 'war', text: 'US, British and French aircraft begin patrolling southern Iraq. Patrols — and periodic exchanges of fire — continue for more than a decade.' },
  { y: 1993, date: '26 Jun 1993', title: 'Missile strike on Baghdad', tag: 'war', text: 'US cruise missiles hit Iraqi intelligence headquarters after an alleged plot to assassinate former President George H. W. Bush in Kuwait.' },
  { y: 1994, date: '1994 – 1998', title: 'Kurdish civil war', tag: 'war', text: 'The two main Kurdish parties, the KDP and PUK, fight for control of the north. In 1996 Iraqi government forces briefly enter Erbil. A US-brokered accord ends the conflict in 1998.' },
  { y: 1996, date: 'Dec 1996', title: 'Oil-for-Food', tag: 'diplomacy', text: 'After years in which sanctions devastated public health and living standards, a UN programme lets Iraq sell oil to buy food and medicine.' },
  { y: 1998, date: '16 – 19 Dec 1998', title: 'Operation Desert Fox', tag: 'war', text: 'After weapons inspectors are withdrawn, the US and UK carry out four days of air and missile strikes. Inspectors do not return for four years.' },
  { y: 2002, date: '8 Nov 2002', title: 'Resolution 1441', tag: 'diplomacy', text: 'The Security Council gives Iraq a "final opportunity" to comply with disarmament obligations. Inspectors led by Hans Blix return and report no stockpiles.' },
  { y: 2003, date: '20 Mar 2003', title: 'The invasion', tag: 'war', text: 'Without a further UN resolution, a US-led coalition invades from Kuwait. The stated aim is to remove weapons of mass destruction; none are found.' },
  { y: 2003, date: '5 – 9 Apr 2003', title: 'Fall of Baghdad', tag: 'war', mission: 'thunder', text: 'Armoured "Thunder Runs" penetrate the capital. On 9 April the government collapses and a statue of Saddam Hussein is pulled down in Firdos Square. Widespread looting follows.' },
  { y: 2003, date: 'May 2003', title: 'CPA Orders 1 and 2', tag: 'politics', text: 'The Coalition Provisional Authority bars senior Ba\'ath Party members from public jobs and dissolves the Iraqi armed forces, putting hundreds of thousands of men out of work.' },
  { y: 2003, date: '19 Aug 2003', title: 'Canal Hotel bombing', tag: 'atrocity', text: 'A truck bomb destroys the UN headquarters in Baghdad, killing 22 people including envoy Sérgio Vieira de Mello. Ten days later a bombing in Najaf kills Ayatollah Mohammed Baqir al-Hakim and scores of worshippers.' },
  { y: 2003, date: '13 Dec 2003', title: 'Saddam Hussein captured', tag: 'politics', text: 'US forces find the former president hiding in a small underground shelter near Tikrit.' },
  { y: 2004, date: 'Apr 2004', title: 'Two uprisings and a scandal', tag: 'war', text: 'Marines assault Fallujah and are ordered to halt; Muqtada al-Sadr\'s Mahdi Army rises across the south; and photographs of prisoner abuse at Abu Ghraib are published.' },
  { y: 2004, date: '28 Jun 2004', title: 'Sovereignty transferred', tag: 'politics', text: 'The occupation authority hands power to an interim Iraqi government under Ayad Allawi.' },
  { y: 2004, date: '7 Nov – Dec 2004', title: 'Second Battle of Fallujah', tag: 'war', mission: 'fallujah', text: 'Operation Phantom Fury / al-Fajr retakes the city in weeks of house-to-house fighting.' },
  { y: 2005, date: '2005', title: 'A year of votes', tag: 'politics', text: 'Iraqis vote three times: for a transitional assembly in January, on a new constitution in October, and for a full-term parliament in December. Jalal Talabani becomes president.' },
  { y: 2006, date: '22 Feb 2006', title: 'Samarra shrine bombing', tag: 'atrocity', text: 'The destruction of the golden dome of the al-Askari shrine triggers a wave of sectarian killing. Baghdad\'s mixed neighbourhoods are torn apart; millions are displaced.' },
  { y: 2006, date: '30 Dec 2006', title: 'Execution of Saddam Hussein', tag: 'politics', text: 'Convicted by an Iraqi tribunal of crimes against humanity for the Dujail killings, the former president is hanged in Baghdad.' },
  { y: 2007, date: '2007', title: 'The surge and the Awakening', tag: 'war', text: 'The US sends roughly 30,000 additional troops while Sunni tribes in Anbar turn against al-Qaeda in Iraq. Violence peaks, then falls sharply.' },
  { y: 2008, date: 'Mar – Nov 2008', title: 'Basra and the withdrawal accord', tag: 'politics', text: 'Iraqi forces move against militias in Basra in "Charge of the Knights". In November parliament approves an agreement requiring all US forces to leave by the end of 2011.' },
  { y: 2011, date: '18 Dec 2011', title: 'Last US convoy leaves', tag: 'politics', text: 'The final American troops cross into Kuwait, ending a presence of nearly nine years.' },
  { y: 2013, date: '2013', title: 'Protest and resurgence', tag: 'uprising', text: 'Sunni protest camps spread across Anbar and the north; a raid on the Hawija camp in April kills dozens. In Syria\'s war, the Islamic State of Iraq rebuilds itself as ISIS.' },
  { y: 2014, date: '10 Jun 2014', title: 'Fall of Mosul', tag: 'war', text: 'ISIS overruns Iraq\'s second city as army divisions collapse. Days later it massacres some 1,700 cadets at Camp Speicher near Tikrit, and declares a "caliphate" on 29 June.' },
  { y: 2014, date: '13 Jun 2014', title: 'The call from Najaf', tag: 'politics', text: 'Grand Ayatollah Ali al-Sistani calls on Iraqis to defend the country. Tens of thousands volunteer; the Popular Mobilisation Forces take shape.' },
  { y: 2014, date: '3 Aug 2014', title: 'Sinjar', tag: 'atrocity', text: 'ISIS attacks the Yazidi heartland, killing thousands of men and enslaving thousands of women and children — a genocide, by the UN\'s finding. US air strikes begin days later; an international coalition follows.' },
  { y: 2015, date: '2015', title: 'Tikrit, Ramadi', tag: 'war', text: 'Iraqi forces and allied militias retake Tikrit in the spring. Ramadi falls to ISIS in May and is recaptured in December.' },
  { y: 2016, date: 'Jun – Oct 2016', title: 'Fallujah freed, Mosul begins', tag: 'war', text: 'Fallujah is retaken in June. In July a truck bomb in Baghdad\'s Karrada district kills more than 300. On 17 October the operation to liberate Mosul begins.' },
  { y: 2017, date: '10 Jul 2017', title: 'Mosul liberated', tag: 'war', mission: 'mosul', text: 'After nine months, the battle ends in the ruins of the Old City. ISIS had blown up the al-Nuri mosque weeks earlier. In December the government declares the war won.' },
  { y: 2017, date: 'Sep – Oct 2017', title: 'Referendum and Kirkuk', tag: 'politics', text: 'The Kurdistan Region votes overwhelmingly for independence in a referendum Baghdad rejects. Federal forces retake Kirkuk and other disputed territories.' },
  { y: 2019, date: '1 Oct 2019', title: 'Tishreen', tag: 'uprising', text: 'A youth-led protest movement fills Tahrir Square and cities across the south, demanding jobs, services and an end to the post-2003 political order. More than 600 protesters are killed. The prime minister resigns.' },
  { y: 2020, date: '3 Jan 2020', title: 'Baghdad airport strike', tag: 'war', text: 'A US drone strike kills Iranian Quds Force commander Qasem Soleimani and PMF deputy chief Abu Mahdi al-Muhandis. Parliament votes for foreign troops to leave.' },
  { y: 2020, date: '8 Jan 2020', title: 'Missiles on Ain al-Asad', tag: 'war', mission: 'watch', text: 'Iran fires ballistic missiles at bases in Anbar and Erbil. No one is killed; more than a hundred US personnel are later diagnosed with brain injuries.' },
  { y: 2021, date: 'Mar 2021', title: 'A papal visit', tag: 'diplomacy', text: 'Pope Francis makes the first papal visit to Iraq, meeting Grand Ayatollah al-Sistani in Najaf and praying amid the ruins of Mosul.' },
  { y: 2021, date: 'Oct – Dec 2021', title: 'Elections and a changed mission', tag: 'politics', text: 'Early elections called after the protests leave the Sadrist movement in first place. In November a drone attack targets Prime Minister al-Kadhimi\'s home. In December the coalition formally ends its combat role.' },
  { y: 2022, date: 'Jun – Oct 2022', title: 'Deadlock in the Green Zone', tag: 'politics', text: 'Sadr\'s deputies resign; his supporters occupy parliament; clashes in August kill around thirty. In October Mohammed Shia al-Sudani forms a government.' },
  { y: 2023, date: 'Oct 2023', title: 'A new wave of attacks', tag: 'war', text: 'As war erupts in Gaza, armed groups calling themselves the Islamic Resistance in Iraq begin drone and rocket attacks on bases hosting US forces.' },
  { y: 2024, date: 'Jan – Feb 2024', title: 'Strike and counter-strike', tag: 'war', text: 'Iran fires missiles at Erbil. After a drone kills three US soldiers in Jordan, the US hits dozens of targets in Iraq and Syria.' },
  { y: 2024, date: '27 Sep 2024', title: 'An end date', tag: 'diplomacy', text: 'Baghdad and Washington announce that the coalition\'s military mission in Iraq will wind down in two phases, through September 2025 and September 2026.' },
  { y: 2025, date: '11 Nov 2025', title: 'Parliamentary elections', tag: 'politics', text: 'With coalition forces gone from Baghdad and Ain al-Asad, Iraqis vote in the seventh national election since 2003. Turnout rises to about 56%. Prime Minister al-Sudani\'s coalition wins the most seats, but not enough to govern alone.' },
  { y: 2026, date: 'Feb 2026', title: 'Caught in a regional war', tag: 'war', text: 'War between the US, Israel and Iran reaches Iraqi soil, with strikes and drone attacks from more than one direction while government talks are still under way.' },
  { y: 2026, date: 'Apr – May 2026', title: 'A new government', tag: 'politics', text: 'Parliament elects Nizar Amedi as president in April. In May, Ali al-Zaidi — a newcomer to political office — wins a confidence vote as prime minister.' },
  { y: 2026, date: 'Sep 2026', title: 'The last withdrawal', tag: 'diplomacy', text: 'The remaining coalition troops leave the Kurdistan Region, completing the drawdown agreed in 2024. The government sets a new deadline of mid-2027 for bringing armed groups under state control.' },
];

/* ───────────────────────── DOSSIERS ───────────────────────── */

export type Group = 'Iraq' | 'Kurdistan' | 'United States' | 'Iran' | 'United Kingdom' | 'Non-state' | 'International';

export interface Figure {
  id: string;
  name: string;
  role: string;
  years: string;
  group: Group;
  kind: 'Head of state' | 'Politician' | 'Military' | 'Cleric' | 'Militant' | 'Diplomat';
  bio: string;
}

export const FIGURES: Figure[] = [
  { id: 'saddam', name: 'Saddam Hussein', role: 'President of Iraq', years: '1979 – 2003', group: 'Iraq', kind: 'Head of state', bio: 'Ruled Iraq for 24 years through the war with Iran, the invasion of Kuwait and the sanctions era. Captured near Tikrit in December 2003, tried by an Iraqi tribunal for the Dujail killings and executed on 30 December 2006.' },
  { id: 'tariq', name: 'Tariq Aziz', role: 'Foreign Minister · Deputy Prime Minister', years: '1979 – 2003', group: 'Iraq', kind: 'Diplomat', bio: 'The government\'s best-known voice abroad for two decades, including the failed Geneva talks of January 1991. Surrendered to US forces in 2003 and died in custody in 2015.' },
  { id: 'majid', name: 'Ali Hassan al-Majid', role: 'Ba\'ath Party northern bureau chief', years: '1987 – 2003', group: 'Iraq', kind: 'Military', bio: 'A cousin of Saddam Hussein who directed the Anfal campaign against the Kurds, including the chemical attack on Halabja. Convicted of genocide by an Iraqi court and executed in 2010.' },
  { id: 'khairallah', name: 'Adnan Khairallah', role: 'Minister of Defence', years: '1977 – 1989', group: 'Iraq', kind: 'Military', bio: 'Defence minister throughout the Iran–Iraq War and a popular figure in the army. Died in a helicopter crash in 1989.' },
  { id: 'douri', name: 'Izzat Ibrahim al-Douri', role: 'Vice-chairman, Revolutionary Command Council', years: '1979 – 2003', group: 'Iraq', kind: 'Politician', bio: 'The most senior official to evade capture after 2003, later linked to insurgent networks. His death was announced in 2020.' },
  { id: 'sistani', name: 'Ali al-Sistani', role: 'Grand Ayatollah, Najaf', years: '1992 – present', group: 'Iraq', kind: 'Cleric', bio: 'The most senior Shia religious authority in Iraq. Pressed for direct elections in 2004, helped end the 2004 fighting in Najaf, and in June 2014 called on Iraqis to take up arms against ISIS.' },
  { id: 'sadr', name: 'Muqtada al-Sadr', role: 'Cleric · leader of the Sadrist movement', years: '2003 – present', group: 'Iraq', kind: 'Cleric', bio: 'Son of a revered ayatollah killed in 1999. His Mahdi Army fought US forces in 2004 and Iraqi forces in Basra in 2008; his movement later became a major electoral force, finishing first in 2018 and 2021 before he withdrew his deputies in 2022.' },
  { id: 'allawi', name: 'Ayad Allawi', role: 'Interim Prime Minister', years: '2004 – 2005', group: 'Iraq', kind: 'Politician', bio: 'Led the first post-occupation government and authorised the second assault on Fallujah. His bloc narrowly won the most seats in 2010 but could not form a government.' },
  { id: 'jaafari', name: 'Ibrahim al-Jaafari', role: 'Prime Minister', years: '2005 – 2006', group: 'Iraq', kind: 'Politician', bio: 'Headed the transitional government during the drafting of the constitution and the outbreak of sectarian violence after the Samarra bombing.' },
  { id: 'maliki', name: 'Nouri al-Maliki', role: 'Prime Minister', years: '2006 – 2014', group: 'Iraq', kind: 'Politician', bio: 'In office through the civil war, the surge and the US withdrawal. Stepped aside after the fall of Mosul in 2014 but remained a power broker; put forward again for the premiership in early 2026 before the nomination was withdrawn.' },
  { id: 'abadi', name: 'Haider al-Abadi', role: 'Prime Minister', years: '2014 – 2018', group: 'Iraq', kind: 'Politician', bio: 'Took office weeks after ISIS seized a third of the country. Announced the liberation of Mosul in July 2017 and declared victory that December.' },
  { id: 'saadi', name: 'Abdul-Wahab al-Saadi', role: 'Commander, Counter-Terrorism Service', years: '2014 – present', group: 'Iraq', kind: 'Military', bio: 'Led CTS operations in Tikrit, Fallujah and Mosul and became one of the most respected officers in the country. His removal from field command in 2019 helped spark the Tishreen protests; he was appointed head of the CTS in 2020.' },
  { id: 'abdulmahdi', name: 'Adil Abdul-Mahdi', role: 'Prime Minister', years: '2018 – 2020', group: 'Iraq', kind: 'Politician', bio: 'Resigned in late 2019 amid the Tishreen protests and the killing of demonstrators, staying on as caretaker until May 2020.' },
  { id: 'kadhimi', name: 'Mustafa al-Kadhimi', role: 'Prime Minister', years: '2020 – 2022', group: 'Iraq', kind: 'Politician', bio: 'A former journalist and intelligence chief who organised early elections. Survived a drone attack on his residence in November 2021.' },
  { id: 'sudani', name: 'Mohammed Shia al-Sudani', role: 'Prime Minister', years: '2022 – 2026', group: 'Iraq', kind: 'Politician', bio: 'Negotiated the timetable for the coalition\'s departure. His coalition won the most seats in November 2025, but he did not secure a second term.' },
  { id: 'zaidi', name: 'Ali al-Zaidi', role: 'Prime Minister', years: '2026 – present', group: 'Iraq', kind: 'Politician', bio: 'Won a parliamentary confidence vote on 14 May 2026, having not previously held political office. Took over during the final stage of the coalition withdrawal.' },
  { id: 'salih', name: 'Barham Salih', role: 'President of Iraq', years: '2018 – 2022', group: 'Kurdistan', kind: 'Head of state', bio: 'A veteran Kurdish politician and former prime minister of the Kurdistan Region who held the presidency during the Tishreen protests.' },
  { id: 'rashid', name: 'Abdul Latif Rashid', role: 'President of Iraq', years: '2022 – 2026', group: 'Kurdistan', kind: 'Head of state', bio: 'A former water resources minister elected by parliament in October 2022, ending a year of deadlock.' },
  { id: 'amedi', name: 'Nizar Amedi', role: 'President of Iraq', years: '2026 – present', group: 'Kurdistan', kind: 'Head of state', bio: 'A Patriotic Union of Kurdistan politician elected president by parliament in April 2026.' },
  { id: 'talabani', name: 'Jalal Talabani', role: 'President of Iraq', years: '2005 – 2014', group: 'Kurdistan', kind: 'Head of state', bio: 'Founder of the Patriotic Union of Kurdistan and a lifelong opponent of the Ba\'ath government. Became Iraq\'s first Kurdish president and a mediator among its factions. Died in 2017.' },
  { id: 'barzani', name: 'Masoud Barzani', role: 'President of the Kurdistan Region', years: '2005 – 2017', group: 'Kurdistan', kind: 'Politician', bio: 'Leader of the Kurdistan Democratic Party. Led the Peshmerga through the war with ISIS and called the 2017 independence referendum, stepping down after its aftermath.' },
  { id: 'khomeini', name: 'Ruhollah Khomeini', role: 'Supreme Leader of Iran', years: '1979 – 1989', group: 'Iran', kind: 'Head of state', bio: 'Leader of the 1979 revolution. Rejected early ceasefire offers and continued the war into Iraq after 1982, before accepting UN Resolution 598 in July 1988.' },
  { id: 'khamenei', name: 'Ali Khamenei', role: 'President · then Supreme Leader of Iran', years: '1981 – 2026', group: 'Iran', kind: 'Head of state', bio: 'Iran\'s president during the war with Iraq and its supreme leader from 1989, a period in which Tehran built deep influence in Iraqi politics. Killed in February 2026 at the outset of the war between Iran, the United States and Israel.' },
  { id: 'soleimani', name: 'Qasem Soleimani', role: 'Commander, IRGC Quds Force', years: '1998 – 2020', group: 'Iran', kind: 'Military', bio: 'A veteran of the Iran–Iraq War who became the architect of Iran\'s network of allied forces. Advised Iraqi militias fighting US troops after 2003 and ISIS after 2014. Killed by a US drone strike at Baghdad airport on 3 January 2020.' },
  { id: 'muhandis', name: 'Abu Mahdi al-Muhandis', role: 'Deputy chief, Popular Mobilisation Forces', years: '2014 – 2020', group: 'Non-state', kind: 'Militant', bio: 'Founder of Kata\'ib Hezbollah and the operational leader of the PMF during the war against ISIS. Killed alongside Soleimani.' },
  { id: 'zarqawi', name: 'Abu Musab al-Zarqawi', role: 'Leader, al-Qaeda in Iraq', years: '2003 – 2006', group: 'Non-state', kind: 'Militant', bio: 'A Jordanian militant whose network carried out mass-casualty bombings aimed at igniting sectarian war. Killed in a US air strike near Baqubah in June 2006.' },
  { id: 'baghdadi', name: 'Abu Bakr al-Baghdadi', role: 'Leader of ISIS', years: '2010 – 2019', group: 'Non-state', kind: 'Militant', bio: 'Rebuilt al-Qaeda in Iraq\'s successor into ISIS and proclaimed a "caliphate" from Mosul in 2014. Died during a US raid in north-west Syria in October 2019.' },
  { id: 'reagan', name: 'Ronald Reagan', role: 'President of the United States', years: '1981 – 1989', group: 'United States', kind: 'Head of state', bio: 'His administration tilted toward Baghdad during the Iran–Iraq War, restoring diplomatic relations in 1984 and sending the US Navy to escort tankers in the Gulf.' },
  { id: 'bush41', name: 'George H. W. Bush', role: 'President of the United States', years: '1989 – 1993', group: 'United States', kind: 'Head of state', bio: 'Assembled the UN-backed coalition that expelled Iraqi forces from Kuwait in 1991, and chose to stop the ground war after 100 hours rather than advance on Baghdad.' },
  { id: 'schwarzkopf', name: 'H. Norman Schwarzkopf', role: 'Commander, US Central Command', years: '1988 – 1991', group: 'United States', kind: 'Military', bio: 'Commanded coalition forces in Operations Desert Shield and Desert Storm and planned the "left hook" that enveloped Iraqi forces in Kuwait.' },
  { id: 'powell', name: 'Colin Powell', role: 'Chairman of the Joint Chiefs · Secretary of State', years: '1989 – 2005', group: 'United States', kind: 'Military', bio: 'The senior US officer during the 1991 war. As Secretary of State he presented the case on Iraqi weapons to the UN in February 2003 — a speech he later described as a blot on his record.' },
  { id: 'mcmaster', name: 'H. R. McMaster', role: 'Captain, Eagle Troop, 2nd ACR', years: '1991', group: 'United States', kind: 'Military', bio: 'Led the cavalry troop at the centre of the Battle of 73 Easting. Later commanded in Tal Afar in 2005 and served as US National Security Adviser.' },
  { id: 'clinton', name: 'Bill Clinton', role: 'President of the United States', years: '1993 – 2001', group: 'United States', kind: 'Head of state', bio: 'Maintained sanctions and the no-fly zones, ordered missile strikes in 1993 and Operation Desert Fox in 1998, and signed the Iraq Liberation Act making regime change US policy.' },
  { id: 'bush43', name: 'George W. Bush', role: 'President of the United States', years: '2001 – 2009', group: 'United States', kind: 'Head of state', bio: 'Ordered the 2003 invasion, the occupation that followed and the 2007 troop surge, and signed the 2008 agreement that set the US withdrawal for 2011.' },
  { id: 'cheney', name: 'Dick Cheney', role: 'Secretary of Defense · Vice President', years: '1989 – 2009', group: 'United States', kind: 'Politician', bio: 'Ran the Pentagon during Desert Storm and, as vice president, was among the strongest advocates of the 2003 invasion.' },
  { id: 'rumsfeld', name: 'Donald Rumsfeld', role: 'Secretary of Defense', years: '2001 – 2006', group: 'United States', kind: 'Politician', bio: 'Oversaw the invasion plan and the early occupation. Two decades earlier, as a presidential envoy, he had met Saddam Hussein in Baghdad. Resigned in 2006 as the war worsened.' },
  { id: 'franks', name: 'Tommy Franks', role: 'Commander, US Central Command', years: '2000 – 2003', group: 'United States', kind: 'Military', bio: 'Commanded the 2003 invasion, reaching Baghdad in three weeks with a far smaller force than in 1991.' },
  { id: 'bremer', name: 'L. Paul Bremer', role: 'Administrator, Coalition Provisional Authority', years: '2003 – 2004', group: 'United States', kind: 'Diplomat', bio: 'Governed Iraq for fourteen months. His first two orders — de-Ba\'athification and the dissolution of the army — remain among the most debated decisions of the war.' },
  { id: 'mattis', name: 'James Mattis', role: 'Commander, 1st Marine Division', years: '2002 – 2004', group: 'United States', kind: 'Military', bio: 'Led the Marines\' advance on Baghdad in 2003 and commanded in Anbar during the first battle of Fallujah. Later US Secretary of Defense.' },
  { id: 'petraeus', name: 'David Petraeus', role: 'Commander, Multi-National Force – Iraq', years: '2007 – 2008', group: 'United States', kind: 'Military', bio: 'Commanded the 101st Airborne in Mosul in 2003 and returned to lead the surge and its counter-insurgency strategy.' },
  { id: 'obama', name: 'Barack Obama', role: 'President of the United States', years: '2009 – 2017', group: 'United States', kind: 'Head of state', bio: 'Completed the withdrawal of US troops in 2011, then ordered air strikes and advisers back in 2014 as part of the coalition against ISIS.' },
  { id: 'trump', name: 'Donald Trump', role: 'President of the United States', years: '2017 – 2021 · 2025 – present', group: 'United States', kind: 'Head of state', bio: 'In office for the end of the Mosul campaign; ordered the January 2020 strike on Qasem Soleimani. The final US withdrawal from Iraq was completed during his second term.' },
  { id: 'biden', name: 'Joe Biden', role: 'President of the United States', years: '2021 – 2025', group: 'United States', kind: 'Head of state', bio: 'Formally ended the US combat mission in December 2021 and agreed the 2024 timetable to wind down the coalition. As a senator he had voted to authorise the 2003 war.' },
  { id: 'blair', name: 'Tony Blair', role: 'Prime Minister of the United Kingdom', years: '1997 – 2007', group: 'United Kingdom', kind: 'Head of state', bio: 'Committed British forces to Desert Fox in 1998 and to the 2003 invasion. A public inquiry reported in 2016 that the case for war had been presented with unjustified certainty.' },
  { id: 'major', name: 'John Major', role: 'Prime Minister of the United Kingdom', years: '1990 – 1997', group: 'United Kingdom', kind: 'Head of state', bio: 'Took office weeks before Desert Storm, in which Britain fielded the second-largest Western contingent, and backed the 1991 safe haven for the Kurds.' },
  { id: 'blix', name: 'Hans Blix', role: 'Chief UN weapons inspector', years: '2000 – 2003', group: 'International', kind: 'Diplomat', bio: 'Led the inspections that returned to Iraq in late 2002. Reported no evidence of active weapons programmes and asked for more time.' },
  { id: 'demello', name: 'Sérgio Vieira de Mello', role: 'UN Special Representative in Iraq', years: '2003', group: 'International', kind: 'Diplomat', bio: 'A veteran Brazilian diplomat sent to lead the UN mission after the invasion. Killed in the Canal Hotel bombing on 19 August 2003.' },
];

/* ───────────────────────── ARSENAL ───────────────────────── */

export interface ArsenalItem {
  id: string;
  name: string;
  cls: string;
  origin: string;
  era: string;
  model: string;
  stats: [string, string][];
  text: string;
}

export const ARSENAL: ArsenalItem[] = [
  { id: 'f15e', name: 'F-15E Strike Eagle', cls: 'Strike fighter', origin: 'United States', era: '1991 – 2020s', model: 'f15', stats: [['Crew', '2'], ['Top speed', 'Mach 2.5'], ['Role', 'Deep strike']], text: 'A two-seat strike fighter that flew deep interdiction and Scud-hunting missions in 1991, and returned over Iraq in 2003 and against ISIS. You fly it in OPENING NIGHT.' },
  { id: 'f117', name: 'F-117A Nighthawk', cls: 'Stealth attack aircraft', origin: 'United States', era: '1991 – 2003', model: 'f117', stats: [['Crew', '1'], ['Top speed', 'High subsonic'], ['Role', 'Precision strike']], text: 'The faceted "stealth fighter" struck the most heavily defended targets in Baghdad on the first night of Desert Storm, and opened the 2003 war with a strike on a suspected leadership bunker.' },
  { id: 'a10', name: 'A-10 Thunderbolt II', cls: 'Close air support', origin: 'United States', era: '1991 – 2020s', model: 'a10', stats: [['Crew', '1'], ['Gun', '30 mm GAU-8'], ['Role', 'Tank killer']], text: 'Built around a seven-barrel 30 mm cannon. Credited with destroying hundreds of armoured vehicles in 1991 and flew support over Baghdad in 2003 and Mosul in 2016–17.' },
  { id: 'mig25', name: 'MiG-25 "Foxbat"', cls: 'Interceptor', origin: 'Soviet Union · Iraqi Air Force', era: '1980 – 2003', model: 'mig25', stats: [['Crew', '1'], ['Top speed', 'Mach 2.8'], ['Role', 'High-altitude interceptor']], text: 'The fastest fighter in Iraqi service, used throughout the war with Iran. On the first night of Desert Storm an Iraqi MiG-25 is credited with shooting down a US Navy F/A-18. In 2003 several were found buried in the sand.' },
  { id: 'f16iq', name: 'F-16IQ Fighting Falcon', cls: 'Multirole fighter', origin: 'United States · Iraqi Air Force', era: '2015 – present', model: 'f16', stats: [['Crew', '1–2'], ['Top speed', 'Mach 2'], ['Base', 'Balad']], text: 'The backbone of the rebuilt Iraqi Air Force. Delivered from 2015, the jets flew strikes against ISIS from Balad Air Base.' },
  { id: 'ah64', name: 'AH-64 Apache', cls: 'Attack helicopter', origin: 'United States', era: '1991 – 2020s', model: 'heli', stats: [['Crew', '2'], ['Gun', '30 mm chain gun'], ['Missiles', 'Hellfire']], text: 'Apaches fired the first shots of Desert Storm, destroying early-warning radars to open a corridor for the strike aircraft that followed.' },
  { id: 'm1a1', name: 'M1A1 Abrams', cls: 'Main battle tank', origin: 'United States · Iraqi Army', era: '1991 – present', model: 'm1', stats: [['Gun', '120 mm smoothbore'], ['Weight', '~60 t'], ['Crew', '4']], text: 'Its thermal sights and armour proved decisive in 1991. It led the Thunder Runs in 2003; Iraq\'s own army has operated the type since 2010. You command one in 73 EASTING and THUNDER RUN.' },
  { id: 't72', name: 'T-72 "Lion of Babylon"', cls: 'Main battle tank', origin: 'Soviet Union · Iraq', era: '1980 – 2003', model: 't72', stats: [['Gun', '125 mm smoothbore'], ['Weight', '~41 t'], ['Crew', '3']], text: 'The best tank of the Republican Guard, partly assembled in Iraq as the Asad Babil. Effective against Iranian armour in the 1980s; outranged by Western tanks in 1991.' },
  { id: 'owa', name: 'One-way attack drone', cls: 'Loitering munition', origin: 'Various', era: '2021 – 2026', model: 'drone', stats: [['Speed', '~180 km/h'], ['Warhead', '20–50 kg'], ['Guidance', 'GPS / inertial']], text: 'Cheap, slow and hard to detect, delta-wing attack drones became the signature weapon of the 2020s, used repeatedly against bases in Iraq. You defend against them in NIGHT WATCH.' },
  { id: 'cram', name: 'C-RAM "Centurion"', cls: 'Counter-rocket, artillery, mortar', origin: 'United States', era: '2005 – 2026', model: 'cram', stats: [['Gun', '20 mm M61 rotary'], ['Rate of fire', '~4,500 rpm'], ['Role', 'Point defence']], text: 'A land-based version of a naval close-in weapon system, first deployed to protect Baghdad\'s Green Zone. Its radar-guided stream of self-destructing tracers became a familiar sight in the night sky.' },
];
