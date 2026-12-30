/**
 * Feet/inches height fields as typed text.
 *
 * The two fields hold exactly what the user typed. An empty field
 * counts as zero only when the centimetre value is worked out —
 * a zero is never written back into a field the user left blank,
 * so typing feet does not put a 0 in the inches box for the next
 * keystroke to collide with.
 */

export interface FtInFields {
  feet: string;
  inches: string;
}

const CM_PER_INCH = 2.54;

/** Field text for a stored centimetre height; zero parts stay blank. */
export function ftInFieldsFromCm(heightCm: number | undefined): FtInFields {
  if (heightCm == null || !Number.isFinite(heightCm) || heightCm <= 0) {
    return { feet: '', inches: '' };
  }
  const totalInches = Math.round(heightCm / CM_PER_INCH);
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  return {
    feet: feet > 0 ? String(feet) : '',
    inches: inches > 0 ? String(inches) : '',
  };
}

/**
 * Centimetres for the typed fields, or undefined when both are blank.
 * A blank part counts as zero here, at calculation time only.
 */
export function heightCmFromFtIn(feet: string, inches: string): number | undefined {
  const ft = feet.trim() === '' ? 0 : Number(feet);
  const inch = inches.trim() === '' ? 0 : Number(inches);
  if (!Number.isFinite(ft) || !Number.isFinite(inch)) return undefined;
  if (feet.trim() === '' && inches.trim() === '') return undefined;
  return Math.round((ft * 12 + inch) * CM_PER_INCH * 10) / 10;
}
