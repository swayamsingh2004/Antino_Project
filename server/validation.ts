import { z } from 'zod';

// Checks shared by several routes. The messages are shown to the user.

export const idParam = z.coerce.number('The id must be a number').int('The id must be a whole number')
  .positive('The id must be positive').max(2147483647, 'The id is too large');

export const dateField = z.iso.date('Enter a valid date').refine((date) => date >= '1950-01-01', 'Enter a valid date');
