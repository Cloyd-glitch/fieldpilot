import type { PartialDictionary } from './en.js';

/**
 * Starter Filipino dictionary. Missing keys automatically fall back to English.
 * Copy will be reviewed by a Filipino speaker before enabling the language UI.
 */
export const fil: PartialDictionary = {
  'nav.bookings': 'Mga Booking',
  'bookings.board.date': 'Petsa ng iskedyul',
  'mobile.detail.photoSaveError': 'Hindi ma-save ang larawan. Pumili ng JPEG, PNG o WebP na mas maliit sa 5 MB at subukan muli.',
  'mobile.detail.attachmentConflict': 'Hindi naipadala. Nagbago ang job sa server.',
  'mobile.auth.reauthenticate': 'Nag-expire ang session. Mag-sign in gamit ang parehong account para maituloy ang mga naka-save na pagbabago.',
  'mobile.auth.sameAccount': 'Gamitin ang parehong account at negosyo para maibalik ang mga naka-save na pagbabago.',
  'mobile.logout.cachedTitle': 'Mag-sign out sa device na ito?',
  'mobile.logout.cachedBody': 'Aalisin sa device ang mga naka-save na job, lokal na larawan at nakatagong pagbabago.',
  'mobile.logout.error': 'Hindi natapos ang pag-clear ng lokal na data. Subukang mag-sign out muli.',
  'mobile.logout.discardSaved': 'Burahin ang naka-save na data',
  'styleguide.tokens.details': 'Mga detalye ng hugis, galaw at teksto',
  'styleguide.tokens.contrast': 'Contrast sa ibabaw',
  'nav.customers': 'Mga Customer',
  'common.retry': 'Subukan muli',
  'common.cancel': 'Kanselahin',
  'status.en_route': 'Papunta na',
  'status.done': 'Tapos na',
  'bookings.count': {
    zero: 'Walang booking',
    one: '{count} booking',
    other: '{count} na booking',
  },
};
