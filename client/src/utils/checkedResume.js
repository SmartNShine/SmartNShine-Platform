// Carries a resume from the free check to the editor while its owner signs up. It stays in this tab,
// is taken out once, and is ignored after an hour in case someone else is using the computer by then.
const KEY = "checked-resume";
const HOUR = 60 * 60 * 1000;

const readAsDataUrl = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

/** Files too big for the browser's storage are not kept. Their owner picks them again on the upload page. */
export async function keepCheckedResume(file) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({name: file.name, type: file.type, at: Date.now(), data: await readAsDataUrl(file)}));
  } catch {
    dropCheckedResume();
  }
}

export function dropCheckedResume() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Storage is blocked, so nothing was kept.
  }
}

/** The kept file, or null. It can only be taken once. */
export function takeCheckedResume() {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY));
    dropCheckedResume();
    if (!kept || Date.now() - kept.at > HOUR) return null;
    const bytes = Uint8Array.from(atob(kept.data.split(",")[1]), (letter) => letter.charCodeAt(0));
    return new File([bytes], kept.name, {type: kept.type});
  } catch {
    return null;
  }
}
