export type Lang = 'hi' | 'en'
const hi = {
  retail: 'दवा की दुकान', hospital: 'अस्पताल की फार्मेसी', dl: 'ड्रग लाइसेंस नं.', call: 'फ़ोन करें', open: 'समय',
  updated: 'स्टॉक की तारीख', today: 'आज', yesterday: 'कल', daysAgo: (n: number) => `${n} दिन पहले`,
  late: 'यह सूची एक हफ़्ते से पुरानी है। आने से पहले दुकान पर फ़ोन कर लें।',
  search: 'दवा या साल्ट का नाम लिखें', searchBtn: 'खोजें', clear: 'पूरी सूची देखें', stock: 'दवाओं का स्टॉक',
  medicines: (n: number) => `${n.toLocaleString('en-IN')} दवाएँ`, found: (n: number, q: string) => `“${q}” के लिए ${n.toLocaleString('en-IN')} दवाएँ मिलीं`,
  none: (q: string) => `“${q}” नहीं मिली। स्पेलिंग जाँचें या साल्ट के नाम से खोजें।`,
  inStock: 'उपलब्ध', out: 'अभी नहीं है', qty: 'मात्रा', mrp: 'एमआरपी', ptr: 'खरीद मूल्य', ptc: 'मरीज़ के लिए मूल्य', to: 'से',
  medicine: 'दवा', prev: 'पिछला पेज', next: 'अगला पेज', page: (a: number, b: number) => `पेज ${a} / ${b}`,
  pharmacist: 'फार्मासिस्ट', reg: 'पंजीकरण सं.', holder: 'लाइसेंस धारक', licence: 'ड्रग लाइसेंस', form: 'फॉर्म', validTo: 'मान्य', until: 'तक', address: 'दुकान का पता',
  foot: 'यह जानकारी दुकान ने दी है। यह FSDA या सरकार की वेबसाइट नहीं है।', other: 'English', papers: 'फार्मासिस्ट और लाइसेंस देखें', draft: 'यह पेज अभी प्रकाशित नहीं है। इसे केवल आप देख सकते हैं।',
}
const en: typeof hi = {
  retail: 'Medical store', hospital: 'Hospital pharmacy', dl: 'Drug licence no.', call: 'Call the shop', open: 'Open',
  updated: 'Stock list dated', today: 'today', yesterday: 'yesterday', daysAgo: (n) => `${n} days ago`,
  late: 'This list is more than a week old. Call the shop before you visit.',
  search: 'Type a medicine or salt name', searchBtn: 'Search', clear: 'Show the full list', stock: 'Medicines in stock',
  medicines: (n) => `${n.toLocaleString('en-IN')} medicines`, found: (n, q) => `${n.toLocaleString('en-IN')} found for “${q}”`,
  none: (q) => `Nothing found for “${q}”. Check the spelling, or search by salt name.`,
  inStock: 'In stock', out: 'Not in stock', qty: 'Quantity', mrp: 'MRP', ptr: 'Purchase price', ptc: 'Patient price', to: 'to',
  medicine: 'Medicine', prev: 'Previous page', next: 'Next page', page: (a, b) => `Page ${a} of ${b}`,
  pharmacist: 'Pharmacist', reg: 'Registration no.', holder: 'Licence holder', licence: 'Drug licence', form: 'Form', validTo: 'Valid to', until: '', address: 'Shop address',
  foot: 'The shop supplies this information. This is not an FSDA or government website.', other: 'हिन्दी', papers: 'See pharmacist and licence', draft: 'This page is not published yet. Only you can see it.',
}
export const words = (lang: Lang) => (lang === 'hi' ? hi : en)
export type Words = typeof hi
