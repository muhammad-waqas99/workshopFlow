// WhatsApp Click to Chat accepts text. Keep PDFs local until manually attached.
function compact(value) {
  const s = String(value ?? "").trim();
  return /^\+?[0-9 ()-]+$/.test(s)
    ? s.replace(/[ ()-]/g, "").replace(/^00/, "+")
    : "";
}
export function recipientNumber(saved, entered, walkIn = false) {
  const original = compact(saved),
    target = compact(entered);
  if (!walkIn && !original)
    throw Error("Add a valid phone to this contact first.");
  if (
    !/^\+?[1-9]\d{7,14}$/.test(target) ||
    /^(\d)\1+$/.test(target.replace("+", ""))
  )
    throw Error(
      "Enter an international number with its country code, such as +1 202 555 0106.",
    );
  const digits = target.replace("+", "");
  if (original) {
    if (/^0[1-9]\d{6,13}$/.test(original)) {
      const local = original.slice(1);
      if (
        !digits.endsWith(local) ||
        digits.length <= local.length ||
        digits.length - local.length > 3
      )
        throw Error(
          "Include the country code and the saved local number without its first zero.",
        );
    } else if (original.replace("+", "") !== digits)
      throw Error(
        "The number must match this contact. Edit the saved phone first.",
      );
  }
  return digits;
}
export function chatLink(number, text) {
  if (!/^[1-9]\d{7,14}$/.test(number) || !text.trim())
    throw Error("Check the phone and message.");
  return "https://wa.me/" + number + "?text=" + encodeURIComponent(text);
}
