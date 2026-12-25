const section = document.querySelector('#salon-photos');
const grid = document.querySelector('#home-salon-photos');
if (grid) {
  try {
    const response = await fetch('/api/gallery');
    if (!response.ok) throw new Error('Gallery unavailable');
    const photos = await response.json();
    if (!Array.isArray(photos)) throw new Error('Invalid gallery');
    if (photos.length) {
      const heroImg = document.querySelector('#hero-photo');
      if (heroImg && photos[0]?.url) {
        heroImg.src = photos[0].url;
        heroImg.alt = photos[0].title || heroImg.alt;
      }
      const cards = photos.slice(0, 3).map(photo => {
        const figure = document.createElement('figure');
        const link = document.createElement('a');
        link.href = '/gallery.html';
        link.setAttribute('aria-label', 'View salon gallery: ' + photo.title);
        const image = document.createElement('img');
        image.src = photo.url;
        image.alt = photo.title;
        image.loading = 'lazy';
        image.decoding = 'async';
        image.width = 640;
        image.height = 480;
        link.append(image);
        const caption = document.createElement('figcaption');
        caption.textContent = photo.title;
        figure.append(link, caption);
        return figure;
      });
      grid.replaceChildren(...cards);
      if (section) section.hidden = false;
    } else if (section) {
      section.hidden = true;
    }
  } catch {
    if (section) section.hidden = true;
  }
}
