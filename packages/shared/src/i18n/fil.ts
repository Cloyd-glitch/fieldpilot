import type { PartialDictionary } from './en.js';

/**
 * Starter Filipino dictionary. Missing keys automatically fall back to English.
 * Copy will be reviewed by a Filipino speaker before enabling the language UI.
 */
export const fil: PartialDictionary = {
  'nav.bookings': 'Mga Booking',
  'bookings.board.date': 'Petsa ng iskedyul',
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
