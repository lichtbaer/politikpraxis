/**
 * #563: Merkt sich die moderierte Runde für diesen Tab. Ohne das startete nach einem Neuladen
 * unbemerkt eine normale Partie, die ihre Statistik überträgt.
 */
import { validiereRunde, type ModerierteRunde } from '../core/moderierteRunde';

const KEY = 'politikpraxis_runde';

export function merkeRunde(runde: ModerierteRunde | null): void {
  try {
    if (runde) sessionStorage.setItem(KEY, JSON.stringify(runde));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Speicher blockiert: Die Runde läuft trotzdem, nur ein Neuladen braucht dann wieder den Link
  }
}

export function gemerkteRunde(): ModerierteRunde | null {
  try {
    return validiereRunde(JSON.parse(sessionStorage.getItem(KEY) ?? 'null'));
  } catch {
    return null;
  }
}
