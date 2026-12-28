/* Which file of the published look-up holds a barcode: its last four digits, so 10,000 small files of much the same size. Shared by the
   update that writes them and the app that reads one. */
'use strict';
module.exports = { name: function (gtin) { return String(gtin).slice(-4); } };
