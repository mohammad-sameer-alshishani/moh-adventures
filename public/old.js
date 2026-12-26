// An engine from before 2023 cannot read the site at all. Say so, instead of a picture that loads forever.
if (!(window.CSS && CSS.supports && CSS.supports('container-type', 'size'))) {
  document.getElementById('loadt').textContent = /MohAdventuresApp/.test(navigator.userAgent) ? 'محرك المتصفح على هالتليفون قديم. حدّث «Android System WebView» من Play Store، وبعدها ارجع افتح التطبيق.' : 'هالمتصفح قديم. حدّثه، وبعدها ارجع افتح الموقع.';
  document.querySelector('#load i').style.display = 'none';
}
