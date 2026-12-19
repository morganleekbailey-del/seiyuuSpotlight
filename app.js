// Seiyuu Spotlight: find anime through their voice cast, using the TVmaze API.
const API = 'https://api.tvmaze.com';

let selectedShowId = null; // the show the user picked; used to ignore late answers
let credits = null;        // { both: [], a: [], b: [] } once the comparison has loaded

// helpers

// Fetch JSON from TVmaze. Throws an error with a friendly message if it fails.
async function getJSON(path) {
  let response;
  try {
    response = await fetch(API + path);
  } catch {
    throw new Error('Could not reach TVmaze. Check your connection.');
  }
  if (!response.ok) throw new Error(`TVmaze returned an error (HTTP ${response.status}).`);
  return response.json();
}

// Show a loading, info or error message. Errors get a Retry button.
function setStatus(box, type, message, retry) {
  box.replaceChildren(); 
  if (!type) return;
  const alertClass = { loading: 'alert-secondary', info: 'alert-info', error: 'alert-danger' }[type];
  const div = document.createElement('div');
  div.className = `alert ${alertClass} py-2 mb-2`;
  div.textContent = message;
  if (retry) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-sm btn-outline-dark ms-2';
    btn.textContent = 'Retry';
    btn.addEventListener('click', retry);
    div.append(btn);
  }
  box.append(div);
}

// An <img>, or a grey "No image" box if TVmaze has no image or it fails to load.
function makeImage(image, alt, className) {
  const box = document.createElement('div');
  box.className = `${className} no-image`;
  box.textContent = 'No image';
  if (!image || !image.medium) return box;

  const img = document.createElement('img');
  img.src = image.medium;
  img.alt = alt;
  img.className = className;
  img.onerror = () => img.replaceWith(box); // image link is broken
  return img;
}

function yearOf(show) {
  return show.premiered ? show.premiered.slice(0, 4) : 'Year unknown';
}

// TVmaze summaries contain HTML tags, keep only the text.
function stripTags(html) {
  return new DOMParser().parseFromString(html || '', 'text/html').body.textContent;
}

// Kamiya Hiroshi or Kaji Yuki (TVmaze may write the name in either order, or "Yuuki").
function isFeatured(name) {
  const n = (name || '').toLowerCase();
  return (n.includes('kamiya') && n.includes('hiroshi')) || (n.includes('kaji') && n.includes('yu'));
}

// code for search bar

const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-input');
const searchStatus = document.getElementById('search-status');
const searchResults = document.getElementById('search-results');

searchForm.addEventListener('submit', (event) => {
  event.preventDefault();
  searchShows(searchInput.value.trim()); //grabs user input, e.g "dragon ball"
});


//checks for connection to TVMaze, function accepts 'query' and validates it.
async function searchShows(query) {
  searchResults.replaceChildren();
  if (!query) {
    setStatus(searchStatus, 'info', 'Please type a show title.');
    return;
  }
  setStatus(searchStatus, 'loading', 'Searching…');
  try {
    const results = await getJSON(`/search/shows?q=${encodeURIComponent(query)}`);
    if (results.length === 0) {
      setStatus(searchStatus, 'info', `No shows found for "${query}".`);
      return;
    }
    setStatus(searchStatus, null);
    results.forEach((result) => searchResults.append(makeResult(result.show)));
  } catch (error) {
    setStatus(searchStatus, 'error', error.message, () => searchShows(query));
  }
}

function makeResult(show) {
  const li = document.createElement('li');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'result-btn'; // listed as show options

  const text = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = show.name;
  const meta = document.createElement('div');
  meta.className = 'meta';
  meta.textContent = `${yearOf(show)} · ${show.language || 'Language unknown'} · ${show.genres.join(', ') || 'No genre'}`;
  text.append(title, meta);

  btn.append(makeImage(show.image, '', 'thumb'), text);
  btn.addEventListener('click', () => {
    //whenever any of the buttons are clicked under the class "result-btn", the "show-section" is unhidden, and displays information based off the selection
    document.querySelectorAll('.result-btn').forEach((b) => b.classList.remove('selected'));
    btn.classList.add('selected'); //highlights whichever button is selected by adding to the class: class="result-btn selected"
    selectShow(show);
  });
  li.append(btn);
  return li;
}

// selected show + cast (second endpoint)

const showSection = document.getElementById('show-section'); //hidden by default
const showDetails = document.getElementById('show-details');
const castStatus = document.getElementById('cast-status');
const castList = document.getElementById('cast-list'); //lists cast members

function selectShow(show) {
  selectedShowId = show.id;
  showSection.hidden = false; //hidden until a result is chosen: "result-btn selected"

  const info = document.createElement('div');
  const name = document.createElement('h3');
  name.className = 'h5';
  name.textContent = show.name;
  const meta = document.createElement('p');
  meta.className = 'meta'; //addresses ONLY p elements with this tag
  meta.textContent = `${yearOf(show)} · ${show.language || 'Language unknown'} · ${show.genres.join(', ') || 'No genre'}`;
  const summary = document.createElement('p');
  summary.className = 'small';
  summary.textContent = stripTags(show.summary) || 'No summary available.';
  info.append(name, meta, summary);

  const wrap = document.createElement('div');
  wrap.className = 'show-details';
  wrap.append(makeImage(show.image, `${show.name} poster`, 'poster'), info);
  showDetails.replaceChildren(wrap);

  document.getElementById('show-heading').focus();
  loadCast(show);
}

async function loadCast(show) {
  castList.replaceChildren();
  setStatus(castStatus, 'loading', 'Loading cast…');
  try {
    const cast = await getJSON(`/shows/${show.id}/cast`);
    if (show.id !== selectedShowId) return; // user picked another show meanwhile
    if (cast.length === 0) {
      setStatus(castStatus, 'info', 'TVmaze has no cast listed for this show.');
      return;
    }
    setStatus(castStatus, null);
    cast.forEach((member) => castList.append(makeCastItem(member)));
  } catch (error) {
    if (show.id !== selectedShowId) return;
    setStatus(castStatus, 'error', error.message, () => loadCast(show));
  }
}

function makeCastItem(member) {
  const li = document.createElement('li');
  const name = document.createElement('strong');
  name.textContent = member.person.name;
  const role = document.createElement('div');
  role.className = 'meta';
  role.textContent = member.character && member.character.name ? `as ${member.character.name}` : 'Role not listed';
  li.append(name, role);
  if (isFeatured(member.person.name)) {
    li.classList.add('featured');
    name.textContent += ' ★ Featured';
  }
  return li;
}

// feature: compare Kamiya Hiroshi and Kaji Yuki 

const compareBtn = document.getElementById('compare-btn');
const compareStatus = document.getElementById('compare-status');
const compareOutput = document.getElementById('compare-output');
const groupSelect = document.getElementById('group-select');
const groupList = document.getElementById('group-list');
const chart = document.getElementById('chart');
const chartText = document.getElementById('chart-text');

compareBtn.addEventListener('click', loadComparison);
groupSelect.addEventListener('change', showGroup);

// Find the actor on TVmaze, then return a Map of showId -> show for all their credits.
async function loadActorShows(name) {
  const people = await getJSON(`/search/people?q=${encodeURIComponent(name)}`);
  if (people.length === 0) throw new Error(`${name} was not found on TVmaze.`);
  const list = await getJSON(`/people/${people[0].person.id}/castcredits?embed=show`);
  const shows = new Map();
  list.forEach((credit) => {
    const show = credit._embedded.show;
    shows.set(show.id, show); // a Map removes duplicates when they voice 2 characters in one show
  });
  return shows;
}

async function loadComparison() {
  setStatus(compareStatus, 'loading', 'Loading both actors\u2019 shows…');
  compareBtn.disabled = true;
  try {
    const kamiya = await loadActorShows('Hiroshi Kamiya');
    const kaji = await loadActorShows('Yuki Kaji');

    // Split into shared shows and shows only one of them did.
    credits = { both: [], a: [], b: [] };
    kamiya.forEach((show, id) => (kaji.has(id) ? credits.both : credits.a).push(show));
    kaji.forEach((show, id) => { if (!kamiya.has(id)) credits.b.push(show); });

    setStatus(compareStatus, null);
    compareOutput.hidden = false;
    showGroup();
  } catch (error) {
    setStatus(compareStatus, 'error', error.message, loadComparison);
  } finally {
    compareBtn.disabled = false;
  }
}

// Runs when the comparison loads and whenever the "Show me" dropdown changes.
function showGroup() {
  const shows = credits[groupSelect.value];
  const label = groupSelect.options[groupSelect.selectedIndex].text;

  // List the shows, newest first. Clicking one opens it in the "Selected show" panel.
  groupList.replaceChildren();
  [...shows].sort((x, y) => (y.premiered || '').localeCompare(x.premiered || '')).forEach((show) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-link p-0 text-start';
    btn.textContent = `${show.name} (${yearOf(show)})`;
    btn.addEventListener('click', () => selectShow(show));
    li.append(btn);
    groupList.append(li);
  });
  if (shows.length === 0) groupList.textContent = 'No shows in this group.';

  drawChart(shows, label);
}

// Bar chart of how many shows premiered in each decade.
function drawChart(shows, label) {
  const counts = {};
  shows.forEach((show) => {
    const decade = show.premiered ? `${show.premiered.slice(0, 3)}0s` : 'Unknown';
    counts[decade] = (counts[decade] || 0) + 1;
  });
  const decades = Object.keys(counts).sort();

  const ctx = chart.getContext('2d');
  const w = chart.width;
  const h = chart.height;
  ctx.clearRect(0, 0, w, h);
  ctx.font = '14px sans-serif';
  ctx.textAlign = 'center';

  const max = Math.max(1, ...Object.values(counts));
  const slot = w / Math.max(1, decades.length);
  decades.forEach((decade, i) => {
    const barHeight = (counts[decade] / max) * (h - 60);
    const x = i * slot + slot * 0.2;
    const y = h - 30 - barHeight;
    ctx.fillStyle = '#4b2fb0';
    ctx.fillRect(x, y, slot * 0.6, barHeight);
    ctx.fillStyle = '#222';
    ctx.fillText(counts[decade], x + slot * 0.3, y - 8);
    ctx.fillText(decade, x + slot * 0.3, h - 10);
  });
  if (decades.length === 0) ctx.fillText('No shows to chart', w / 2, h / 2);

  // Text equivalent of the chart.
  const parts = decades.map((d) => `${d}: ${counts[d]}`);
  chartText.textContent = `${label}: ${shows.length} show${shows.length === 1 ? '' : 's'}. ` +
    (parts.length ? `By decade: ${parts.join(', ')}.` : '');
}
