/**
 * Sinhala wording helpers: joined letters, names, and the Sinhala of the
 * wording the app itself writes.
 */

/** CSS font stacks for guests reading in Sinhala. Each font is one complete file, so joined letters (ත්‍ර, ල්‍ය) never split across files. */
export const SI_DISPLAY = "'Invite Sinhala Display', 'Abhaya Libre', 'Noto Serif Sinhala', serif";
export const SI_TEXT = "'Invite Sinhala Text', 'Noto Serif Sinhala', serif";

const ZWJ = "\u200D";

/**
 * Many keyboards leave out the invisible joiner, so චාරිත්ර shows as two
 * loose letters. Put it back before ර and ය: චාරිත්‍රය, මංගල්‍යය.
 */
export function joinSinhala(text: string): string {
  return text.replace(/([\u0D9A-\u0DC6]\u0DCA)(?=[රය])/g, `$1${ZWJ}`);
}

/** Common first names, as families usually write them. Couples can type their own spelling. */
const NAMES: Record<string, string> = {
  pasidu: "පසිදු", pasindu: "පසිදු", pasiduni: "පසිදුනි", pasinduni: "පසිදුනි",
  amaya: "අමායා", anjali: "අංජලි", chamara: "චමර", chathura: "චතුර", dilani: "දිලානි", dilini: "දිලිනි", dilshan: "දිල්ශාන්", dinesh: "දිනේෂ්",
  gayan: "ගයාන්", hiruni: "හිරුනි", ishara: "ඉෂාරා", isuru: "ඉසුරු", kasun: "කසුන්", kavindu: "කවිඳු", kavindi: "කවිඳි", lahiru: "ලහිරු",
  madhavi: "මාධවි", malsha: "මල්ෂා", nadeesha: "නදීෂා", nimal: "නිමල්", nimasha: "නිමාෂා", nuwan: "නුවන්", pasan: "පසන්", piumi: "පියුමි",
  roshan: "රොෂාන්", ruwan: "රුවන්", sachini: "සචිනි", saman: "සමන්", sanduni: "සඳුනි", sewwandi: "සෙව්වන්දි", tharindu: "තරිඳු", tharushi: "තරුෂි", thilini: "තිලිනි", udara: "උදාර",
};

/** A name in Sinhala when every part of it is known; otherwise the name as it was. */
export function sinhalaName(name: string): string {
  const parts = name.trim().split(/\s+/).map((p) => NAMES[p.toLowerCase()]);
  return parts.length && parts.every(Boolean) ? parts.join(" ") : name;
}

const DEFAULT_WORDING: Record<string, string> = {
  "පෝරුව චාරිත්‍රය": "පෝරුවේ චාරිත්‍රය",
  "Together with our families, we joyfully invite you to celebrate our wedding.": "අපගේ දෙපවුලේ සැම සමඟ එක්ව, අපගේ විවාහ මංගල්‍යයට ඔබට ආදරයෙන් ආරාධනා කරමු.",
  "With the blessings of the Noble Triple Gem": "තෙරුවන් සරණයි",
  "With the blessings of our parents and the Triple Gem": "දෙමාපියන්ගේ සහ තෙරුවන්ගේ ආශිර්වාදය ඇතිව",
  "Together with our families": "දෙපවුලේ ආශිර්වාදය ඇතිව",
  "With joy in our hearts": "සතුටින් පිරුණු හදවත් ඇතිව",
  "With love and gratitude, we can't wait to celebrate with you.": "ආදරයෙන් සහ කෘතඥතාවෙන්, ඔබ එනතුරු අපි බලා සිටිමු.",
  "Your presence will be our greatest blessing.": "ඔබගේ පැමිණීම අපට මහත් ආශිර්වාදයකි.",
  "Can't wait to celebrate with you!": "ඔබ සමඟ සමරන්න අපි ආසාවෙන් ඉන්නවා!",
};

/** The Sinhala of wording the app suggested. A couple's own English stays as they wrote it. */
export const sinhalaOf = (text: string): string => DEFAULT_WORDING[text.trim()] ?? text;
