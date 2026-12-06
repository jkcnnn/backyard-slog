// Teams and players. Every name here is invented.
import { seeded } from '../util.js';

const SURNAMES = ['Pemberton', 'Okafor', 'Whitlow', 'Varga', 'Tane', 'Ashby', 'Rourke', 'Felder', 'Iles', 'Corrin', 'Mowbray', 'Halloran', 'Desai', 'Kerrigan', 'Lusk', 'Ngata', 'Fairbairn', 'Quill', 'Barlowe', 'Sato', 'Dunmore', 'Coyle', 'Mahuta', 'Ellery', 'Brandt', 'Oduya', 'Penhale', 'Vos', 'Strand', 'Teague', 'Hollis', 'Achari', 'Moana', 'Rusk', 'Tolley', 'Wren', 'Galt', 'Pryce', 'Seddon', 'Faulds', 'Ikin', 'Joliffe', 'Kaur', 'Linden', 'Marr', 'Nolte', 'Orme', 'Pask', 'Riddell', 'Tuck'];

// Eleven names, always the same for a given team name.
export function squad(teamName) {
  const r = seeded(teamName), pool = [...SURNAMES], out = [];
  for (let i = 0; i < 11; i++) {
    const j = Math.floor(r() * pool.length);
    out.push('ABCDEGHJKLMNPRST'[Math.floor(r() * 16)] + '. ' + pool.splice(j, 1)[0]);
  }
  return out;
}

// n name, ab short name, st star rating 1-5, c kit colour, c2 accent colour.
// The last five players bowl; types sets their style in that order.
export function makeTeam(n, ab, st, c, c2) {
  return {
    n, ab, st, c, c2,
    pl: squad(n),
    types: st >= 4 ? ['pace', 'pace', 'medium', 'spin', 'medium'] : ['medium', 'pace', 'spin', 'medium', 'spin'],
  };
}

export const TEAMS = [
  makeTeam('Harbour Gulls', 'HGU', 1, '#3a8fd6', '#f4f1e6'),
  makeTeam('Southside Swifts', 'SSW', 1, '#e0732b', '#1b2a44'),
  makeTeam('Ironbark Rovers', 'IRO', 2, '#7a4a2a', '#f2c14e'),
  makeTeam('Tidewater Titans', 'TTI', 2, '#17998a', '#f4f1e6'),
  makeTeam('Coastline Comets', 'CCO', 3, '#c8302a', '#ffcf3a'),
  makeTeam('Blackwood Bulls', 'BWB', 3, '#2b2b33', '#e0392f'),
  makeTeam('Summit Sixers', 'SSX', 4, '#7c3fb0', '#ffcf3a'),
  makeTeam('Kauri Kings', 'KAU', 5, '#1f7a3a', '#f4f1e6'),
];

// The player's team. The team creator (roadmap row 6) will replace this with a saved team.
export const ME = makeTeam('Backyard XI', 'BXI', 3, '#1d4fc4', '#ffcf3a');
