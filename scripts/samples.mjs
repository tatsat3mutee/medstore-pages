// Makes the made-up stock files in samples/. Names, prices and quantities are invented.
import { utils, writeFile } from '@e965/xlsx'
import * as XLSX from '@e965/xlsx'
import * as fs from 'node:fs'
XLSX.set_fs?.(fs)
const base = [
  ['PARACIP DEMO 650', '15S', 'DEMO LABS', 'PARACETAMOL', 31], ['CETRI DEMO 10', '10S', 'SAMPLE PHARMA', 'CETIRIZINE', 18.5], ['PANTO DEMO 40', '15S', 'DEMO LABS', 'PANTOPRAZOLE', 124],
  ['METFO DEMO 500', '20S', 'TEST REMEDIES', 'METFORMIN', 42.75], ['AMLO DEMO 5', '15S', 'SAMPLE PHARMA', 'AMLODIPINE', 38.2], ['ORS DEMO ORANGE', '21.8G', 'DEMO LABS', 'ORAL REHYDRATION SALTS', 22],
  ['TELMI DEMO 40', '15S', 'TEST REMEDIES', 'TELMISARTAN', 98], ['COUGH DEMO SYP', '100ML', 'SAMPLE PHARMA', 'DEXTROMETHORPHAN', 115], ['CALCI DEMO D3', '15S', 'DEMO LABS', 'CALCIUM + VITAMIN D3', 132], ['GAUZE DEMO 10CM', '1S', 'TEST SURGICALS', '', 45],
]
const strengths = ['', ' PLUS', ' FORTE', ' SR', ' KID', ' DUO', ' MAX']
const rows = strengths.flatMap((s, k) => base.map(([n, p, m, g, mrp], i) => {
  const price = Math.round(mrp * (1 + k * 0.13) * 100) / 100
  return [n + s, p, m, g, (i * 7 + k * 11) % 9 === 0 ? 0 : ((i * 13 + k * 5) % 60) + 1, price, Math.round(price * 72) / 100, Math.round(price * 95) / 100]
}))
const save = (name, aoa, bookType) => { const b = utils.book_new(); utils.book_append_sheet(b, utils.aoa_to_sheet(aoa), 'Stock'); writeFile(b, `samples/${name}`, { bookType }) }
const twice = rows[0].slice(); twice[4] = 7; twice[5] = 32.5
save('retail-stock.xls', [['DEMO MEDICAL STORE'], ['CLOSING STOCK AS ON 26-12-2026'], [], ['S.No', 'Item Name', 'Packing', 'Mfg. Company', 'Salt', 'Closing Stock', 'M.R.P.', 'P.Rate', 'S.Rate'],
  ...[...rows, twice].map((r, i) => [i + 1, ...r]), ['', 'Grand Total', '', '', '', rows.reduce((a, r) => a + r[4], 0)]], 'biff8')
save('hospital-stock.xlsx', [['Brand Name', 'Pack', 'Manufacturer', 'Generic Name', 'Qty', 'MRP', 'PTR', 'PTC'], ...rows], 'xlsx')
save('unusual-columns.csv', [['Maal', 'Baki', 'Rate'], ...rows.slice(0, 12).map((r) => [r[0], r[4], r[5]])], 'csv')
