// The Location plugin for Glide. → place is Location asks the phone where it is, and gives back
// { lat, lng, map }. Nothing is sent anywhere: map is only an address, opened if someone taps it.
export default function location() {
  return new Promise((done, fail) => {
    if (!navigator.geolocation) return fail(new Error("This browser can't tell where you are."));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const lat = Number(coords.latitude.toFixed(5)), lng = Number(coords.longitude.toFixed(5));
        done({ lat, lng, map: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}` });
      },
      (e) => fail(new Error(e.code === 1
        ? "This app isn't allowed to see where you are. You can turn that on in your browser's settings."
        : "I couldn't find where you are. Check that location is on, then try again.")),
      { timeout: 15000, maximumAge: 60000 });
  });
}
