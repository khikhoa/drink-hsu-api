// "image" là ảnh bìa tương thích với bản cũ. "images" lưu theo thứ tự hiển thị.
function validImage(value) {
  return typeof value === "string" && value.length <= 2048 &&
    (/^https?:\/\/[^\s]+$/i.test(value) || /^\/api\/images\/[a-f\d]{24}$/i.test(value));
}
function gallery(body) {
  const list = body.images === undefined
    ? (body.image === undefined || body.image === "" ? [] : [body.image])
    : body.images;
  if (!Array.isArray(list) || list.length > 6 || !list.every(validImage) ||
      new Set(list).size !== list.length) return null;
  return { images: list, image: list[0] || "" };
}
module.exports = gallery;
