/**
 * TVC tour — the developer's launch film, shot by shot.
 *
 * Source cut: `TVC LHR.mp4` (256.4 s, 848 × 478). The stills in
 * `public/assets/tvc/frames/` were baked from that cut at the mid-point of each
 * shot. Shot boundaries came from a scene-change pass over the whole film
 * (sampled every 250 ms, mean absolute RGB difference against the previous
 * sample, local maxima above 0.15, thinned to 1.5 s) — 58 cuts, of which the 48
 * most distinct are kept here. See `docs/TVC-TOUR.md`.
 *
 * Each entry is one frame in the tour. `camera` links the frame to the live 3D
 * model so the "3D behind" view can pose the tower behind the film plate:
 *
 *   { floorId: 'l01' }          focus that level in the tower
 *   { cameraGoal: 'front' }     front elevation of the envelope
 *   { cameraGoal: 'overview' }  the whole tower + boulevard context
 *
 * Camera links are editorial: they say what the frame is *about*, not a claim
 * about the building. The film's own captions ("21 storey", "6 floors of
 * retail", "7 floors of offices") are reproduced as titles, not as verified
 * facts — the sanctioned drawing set in the gallery is 24 levels.
 */

export type TvcChapterId =
  | 'arrival'
  | 'context'
  | 'tower'
  | 'retail'
  | 'offices'
  | 'residences'
  | 'amenities'
  | 'close'

export interface TvcChapter {
  id: TvcChapterId
  label: string
  /** First frame index (0-based) that belongs to the chapter. */
  startFrame: number
}

export type TvcCameraGoal = 'overview' | 'front'

export interface TvcCameraLink {
  floorId?: string
  cameraGoal?: TvcCameraGoal
}

export interface TvcShot {
  id: string
  /** Timecode in the source cut, `m:ss.s`. */
  timecode: string
  /** Milliseconds into the cut — what the baker seeks to. */
  atMs: number
  label: string
  note: string
  chapter: TvcChapterId
  camera?: TvcCameraLink
  /** Frame file under `public/assets/tvc/frames/`. */
  frame: string
}

export const TVC_FRAME_DIR = 'assets/tvc/frames'

export const TVC_POSTER = 'assets/tvc/poster.jpg'

/** Poster overlay copy, kept next to the data it describes. */
export const TVC_TITLE = 'Serene Heights · launch film'
export const TVC_SUBTITLE = 'Gulberg Main Boulevard, Lahore'

export const TVC_CHAPTERS: TvcChapter[] = [
  { id: 'arrival', label: 'Arrival', startFrame: 0 },
  { id: 'context', label: 'Gulberg', startFrame: 2 },
  { id: 'tower', label: 'The tower', startFrame: 7 },
  { id: 'retail', label: 'Retail', startFrame: 14 },
  { id: 'offices', label: 'Offices', startFrame: 21 },
  { id: 'residences', label: 'Penthouses', startFrame: 30 },
  { id: 'amenities', label: 'Amenities', startFrame: 31 },
  { id: 'close', label: 'Site & close', startFrame: 39 },
]

/**
 * The 48 tour frames, in film order. Labels and notes describe what is actually
 * in each baked still (checked against the frames, not the audio).
 *
 * `atMs` is the mid-point of the shot in the source cut, so a re-bake always
 * lands inside the shot even if a frame or two of drift creeps in. `frame` is
 * the baked file name; a missing frame is handled in the UI (see TvcTour.tsx).
 */
export const TVC_SHOTS: TvcShot[] = [
  {
    id: 'aerial-night',
    timecode: '0:01.7',
    atMs: 1730,
    label: 'Gulberg from the air',
    note: 'Night aerial of the boulevard grid with the site pinned and its landmarks called out — Central Business District, Qarshi Lane, Grand Square Mall, Liberty Roundabout, Gaddafi Stadium.',
    chapter: 'arrival',
    camera: { cameraGoal: 'overview' },
    frame: 'frame-01.jpg',
  },
  {
    id: 'tower-dusk',
    timecode: '0:05.2',
    atMs: 5200,
    label: 'The tower at dusk',
    note: 'The full tower at dusk, lit floor by floor above the retail podium, seen across the palm line.',
    chapter: 'arrival',
    camera: { cameraGoal: 'front' },
    frame: 'frame-02.jpg',
  },
  {
    id: 'liberty-roundabout',
    timecode: '0:08.1',
    atMs: 8090,
    label: '“Next to Liberty Roundabout”',
    note: 'Aerial of the roundabout and its garden, with the title card over the road.',
    chapter: 'context',
    camera: { cameraGoal: 'overview' },
    frame: 'frame-03.jpg',
  },
  {
    id: 'locator-map',
    timecode: '0:12.9',
    atMs: 12860,
    label: 'Liberty, Jam-e-Shirin Park, Gaddafi Stadium',
    note: 'Locator map: the Serene Heights pin, the road from Liberty Market, Saddiq Trade Center and Gaddafi Stadium.',
    chapter: 'context',
    camera: { cameraGoal: 'overview' },
    frame: 'frame-04.jpg',
  },
  {
    id: 'stadium-route',
    timecode: '0:24.0',
    atMs: 24000,
    label: 'Gaddafi Stadium & CBD Route',
    note: 'Aerial route map: Gaddafi Stadium, CBD Route and Kalma Underpass.',
    chapter: 'context',
    camera: { cameraGoal: 'overview' },
    frame: 'frame-05.jpg',
  },
  {
    id: 'site-pin',
    timecode: '0:38.3',
    atMs: 38250,
    label: 'The site, marked',
    note: 'Pin dropped on the plot from the air.',
    chapter: 'context',
    camera: { cameraGoal: 'overview' },
    frame: 'frame-06.jpg',
  },
  {
    id: 'plot-aerial',
    timecode: '0:47.0',
    atMs: 46980,
    label: 'The plot in the block',
    note: 'Aerial of the plot along Main Boulevard with the tower modelled in place.',
    chapter: 'context',
    camera: { cameraGoal: 'overview' },
    frame: 'frame-07.jpg',
  },
  {
    id: 'tower-front-dusk',
    timecode: '0:50.0',
    atMs: 50040,
    label: 'Serene Heights at dusk',
    note: 'The full frontage: bronze fins, double-height shopfronts, palms along the kerb.',
    chapter: 'tower',
    camera: { cameraGoal: 'front' },
    frame: 'frame-08.jpg',
  },
  {
    id: 'boulevard-aerial',
    timecode: '0:54.8',
    atMs: 54800,
    label: 'Along Main Boulevard',
    note: 'The long frontage held against the boulevard from the air.',
    chapter: 'tower',
    camera: { cameraGoal: 'overview' },
    frame: 'frame-09.jpg',
  },
  {
    id: 'strategically-placed',
    timecode: '1:00.1',
    atMs: 60130,
    label: '“Strategically placed at the heart of Gulberg”',
    note: 'Podium and tower seen from above the neighbouring blocks.',
    chapter: 'tower',
    camera: { cameraGoal: 'overview' },
    frame: 'frame-10.jpg',
  },
  {
    id: 'twenty-one-storey',
    timecode: '1:04.7',
    atMs: 64740,
    label: '“21 storey modern commercial tower”',
    note: 'Title card in the film. The sanctioned drawing set is 24 levels — see the disclosure on the plans page.',
    chapter: 'tower',
    camera: { cameraGoal: 'front' },
    frame: 'frame-11.jpg',
  },
  {
    id: 'gulberg-title',
    timecode: '1:12.2',
    atMs: 72170,
    label: '“Gulberg Main Boulevard”',
    note: 'The address card, looking along the frontage.',
    chapter: 'tower',
    camera: { cameraGoal: 'front' },
    frame: 'frame-12.jpg',
  },
  {
    id: 'driveway',
    timecode: '1:15.8',
    atMs: 75790,
    label: 'The drop-off ramp',
    note: 'Ramp descending from the boulevard to a covered drop-off beside the glazed retail corner.',
    chapter: 'tower',
    camera: { floorId: 'l01' },
    frame: 'frame-13.jpg',
  },
  {
    id: 'corner-entrance',
    timecode: '1:18.8',
    atMs: 78750,
    label: 'Corner entrance',
    note: 'Glass corner with shopfronts on two levels, the escalator down to lower ground and cars at the door.',
    chapter: 'tower',
    camera: { floorId: 'l01' },
    frame: 'frame-14.jpg',
  },
  {
    id: 'wide-entrance',
    timecode: '1:23.0',
    atMs: 83000,
    label: '“46 feet wide entrance”',
    note: 'The corner frontage with the arrow marking the 46-foot entrance and the ramp down to lower-ground parking.',
    chapter: 'retail',
    camera: { floorId: 'l01' },
    frame: 'frame-15.jpg',
  },
  {
    id: 'lower-ground-retail',
    timecode: '1:30.9',
    atMs: 90900,
    label: '“Lower ground luxury retail”',
    note: 'Shopfronts along the lower-ground deck, with parking at the doors.',
    chapter: 'retail',
    camera: { floorId: 'l01' },
    frame: 'frame-16.jpg',
  },
  {
    id: 'parking-access',
    timecode: '1:37.8',
    atMs: 97760,
    label: '“With easy parking access to commercial outlets”',
    note: 'Lift lobby opening onto the retail parking deck.',
    chapter: 'retail',
    camera: { floorId: 'l08' },
    frame: 'frame-17.jpg',
  },
  {
    id: 'six-floors-retail',
    timecode: '1:42.7',
    atMs: 102690,
    label: '“6 floors of luxury retail”',
    note: 'Shopfronts at the boulevard with cars at the kerb. The drawings show shop levels 01–07.',
    chapter: 'retail',
    camera: { floorId: 'l04' },
    frame: 'frame-18.jpg',
  },
  {
    id: 'premium-two-storey',
    timecode: '1:47.4',
    atMs: 107420,
    label: '“Premium 2 storey retail unit”',
    note: 'Two-storey glazed shopfront with a planted terrace above.',
    chapter: 'retail',
    camera: { floorId: 'l03' },
    frame: 'frame-19.jpg',
  },
  {
    id: 'floor-to-floor',
    timecode: '1:55.3',
    atMs: 115260,
    label: '“Private in-unit floor to floor elevator”',
    note: 'Inside a shop interior with its own lift, timber floor and planting.',
    chapter: 'retail',
    camera: { floorId: 'l04' },
    frame: 'frame-20.jpg',
  },
  {
    id: 'retail-parking',
    timecode: '1:59.9',
    atMs: 119850,
    label: '“Separate storefront parking for retail outlets across all six floors”',
    note: 'Cars parked at the shopfronts under a skylit ceiling, storefronts either side.',
    chapter: 'retail',
    camera: { floorId: 'l12' },
    frame: 'frame-21.jpg',
  },
  {
    id: 'offices-entry',
    timecode: '2:06.6',
    atMs: 126610,
    label: '“Separate entrance for corporate offices”',
    note: 'Corner street frontage at dusk with the office entrance marked on the right.',
    chapter: 'offices',
    camera: { cameraGoal: 'front' },
    frame: 'frame-22.jpg',
  },
  {
    id: 'offices-dropoff',
    timecode: '2:09.8',
    atMs: 129760,
    label: '“Separate parking for corporate offices”',
    note: 'Basement parking bay with a lift lobby set into the core.',
    chapter: 'offices',
    camera: { cameraGoal: 'front' },
    frame: 'frame-23.jpg',
  },
  {
    id: 'four-floors-parking',
    timecode: '2:17.8',
    atMs: 137820,
    label: '“4 floors of dedicated parking for corporate offices (Level 9–12)”',
    note: 'Title card over the parking decks.',
    chapter: 'offices',
    camera: { floorId: 'l12' },
    frame: 'frame-24.jpg',
  },
  {
    id: 'seven-floors-offices',
    timecode: '2:24.1',
    atMs: 144110,
    label: '“7 floors of corporate offices”',
    note: 'Title card over a fitted reception. The drawings show the upper levels as residences.',
    chapter: 'offices',
    camera: { floorId: 'l18' },
    frame: 'frame-25.jpg',
  },
  {
    id: 'eight-feet-wide',
    timecode: '2:29.1',
    atMs: 149110,
    label: '“8 feet wide”',
    note: 'Glazed corridor running along the floor plate — the film’s own width caption.',
    chapter: 'offices',
    camera: { floorId: 'l19' },
    frame: 'frame-26.jpg',
  },
  {
    id: 'office-reception',
    timecode: '2:32.5',
    atMs: 152490,
    label: 'Office reception',
    note: 'Reception desk with a backlit feature wall, opening onto the workspace.',
    chapter: 'offices',
    camera: { floorId: 'l20' },
    frame: 'frame-27.jpg',
  },
  {
    id: 'office-floor',
    timecode: '2:38.2',
    atMs: 158220,
    label: 'The workspace',
    note: 'Open-plan desks with glass-fronted meeting rooms off the aisle.',
    chapter: 'offices',
    camera: { floorId: 'l20' },
    frame: 'frame-28.jpg',
  },
  {
    id: 'office-lounge',
    timecode: '2:41.6',
    atMs: 161560,
    label: 'Collaboration lounge',
    note: 'Soft seating and planting beside the open-plan desking.',
    chapter: 'offices',
    camera: { floorId: 'l21' },
    frame: 'frame-29.jpg',
  },
  {
    id: 'office-boardroom',
    timecode: '2:44.9',
    atMs: 164900,
    label: 'Boardroom',
    note: 'Long meeting table under linear pendants, glass to the floor plate.',
    chapter: 'offices',
    camera: { floorId: 'l21' },
    frame: 'frame-30.jpg',
  },
  {
    id: 'penthouse-title',
    timecode: '2:52.6',
    atMs: 172600,
    label: '“Luxury duplex penthouses”',
    note: 'Living room of a duplex penthouse with the stair to the upper level.',
    chapter: 'residences',
    camera: { floorId: 'l23' },
    frame: 'frame-31.jpg',
  },
  {
    id: 'helipad-dusk',
    timecode: '2:57.2',
    atMs: 177200,
    label: '“Premium amenities · helipad at the top”',
    note: 'Rooftop landing pad over the top terrace, helicopter down, at dusk.',
    chapter: 'amenities',
    camera: { floorId: 'l24' },
    frame: 'frame-32.jpg',
  },
  {
    id: 'helipad-aerial',
    timecode: '3:00.4',
    atMs: 180400,
    label: 'The roof terrace',
    note: 'Timber pergola, planting and the pad beyond.',
    chapter: 'amenities',
    camera: { floorId: 'l24' },
    frame: 'frame-33.jpg',
  },
  {
    id: 'rooftop-restaurant',
    timecode: '3:03.6',
    atMs: 183600,
    label: '“Rooftop restaurant with a spectacular view”',
    note: 'Terrace dining under the helipad, with the city beyond.',
    chapter: 'amenities',
    camera: { floorId: 'l24' },
    frame: 'frame-34.jpg',
  },
  {
    id: 'amenity-interior',
    timecode: '3:06.5',
    atMs: 186500,
    label: 'Premium amenities · washrooms',
    note: 'Fluted stone, backlit mirrors and planting in the amenity washrooms.',
    chapter: 'amenities',
    camera: { floorId: 'l02' },
    frame: 'frame-35.jpg',
  },
  {
    id: 'luxury-elevators',
    timecode: '3:10.0',
    atMs: 190000,
    label: '“Luxury elevators”',
    note: 'Lift lobby with patterned stone floor, book-matched marble and warm vertical lighting.',
    chapter: 'amenities',
    camera: { floorId: 'l01' },
    frame: 'frame-36.jpg',
  },
  {
    id: 'boutique-cafe',
    timecode: '3:13.9',
    atMs: 193900,
    label: '“Boutique cafe”',
    note: 'Café interior with terracotta tile, rattan seating and a planted bar.',
    chapter: 'amenities',
    camera: { floorId: 'l01' },
    frame: 'frame-37.jpg',
  },
  {
    id: 'mosque',
    timecode: '3:16.9',
    atMs: 196900,
    label: '“Mosque · double heighted (500 capacity)”',
    note: 'Prayer hall with chandeliers, a decorated ceiling and the mihrab ahead.',
    chapter: 'amenities',
    camera: { floorId: 'l23' },
    frame: 'frame-38.jpg',
  },
  {
    id: 'mosque-women',
    timecode: '3:19.6',
    atMs: 199600,
    label: '“Separate mosque for women”',
    note: 'Separate prayer hall with arched windows.',
    chapter: 'amenities',
    camera: { floorId: 'l23' },
    frame: 'frame-39.jpg',
  },
  {
    id: 'feature-list',
    timecode: '3:26.2',
    atMs: 206200,
    label: 'Feature list',
    note: 'Seamless shopfront parking for every retail outlet, direct access to parking levels 9–12, separate high-speed lifts for corporate offices.',
    chapter: 'close',
    camera: { cameraGoal: 'front' },
    frame: 'frame-40.jpg',
  },
  {
    id: 'roof-features',
    timecode: '3:36.2',
    atMs: 216200,
    label: 'Roof features',
    note: 'Roof-top culinary, private aviation via helipad, boutique cafés.',
    chapter: 'close',
    camera: { floorId: 'l24' },
    frame: 'frame-41.jpg',
  },
  {
    id: 'drawings',
    timecode: '3:42.8',
    atMs: 222800,
    label: 'The drawings',
    note: 'A hand drafting on plans. The 2D stage renders the sanctioned drawing sheets, not these.',
    chapter: 'close',
    camera: { cameraGoal: 'overview' },
    frame: 'frame-42.jpg',
  },
  {
    id: 'site-recon',
    timecode: '3:46.0',
    atMs: 226000,
    label: 'Site reconnaissance',
    note: 'Surveyor and excavator on the open plot before work starts.',
    chapter: 'close',
    camera: { cameraGoal: 'overview' },
    frame: 'frame-43.jpg',
  },
  {
    id: 'boulevard-now',
    timecode: '3:49.2',
    atMs: 229200,
    label: 'Along the boulevard',
    note: 'A driving shot along the boulevard, with the stone-and-glass block on the right.',
    chapter: 'close',
    camera: { cameraGoal: 'overview' },
    frame: 'frame-44.jpg',
  },
  {
    id: 'facade-detail',
    timecode: '3:54.5',
    atMs: 234500,
    label: 'Corner detail',
    note: 'Glazed corner with planted ledges, lit from within at dusk.',
    chapter: 'close',
    camera: { cameraGoal: 'front' },
    frame: 'frame-45.jpg',
  },
  {
    id: 'tower-day',
    timecode: '4:01.6',
    atMs: 241600,
    label: 'The tower by day',
    note: 'Full height from across the boulevard, cars along the kerb.',
    chapter: 'close',
    camera: { cameraGoal: 'front' },
    frame: 'frame-46.jpg',
  },
  {
    id: 'tower-day-side',
    timecode: '4:04.6',
    atMs: 244600,
    label: 'Boulevard elevation',
    note: 'The full frontage in daylight, palms and traffic at road level.',
    chapter: 'close',
    camera: { cameraGoal: 'front' },
    frame: 'frame-47.jpg',
  },
  {
    id: 'bookings-open',
    timecode: '4:12.0',
    atMs: 252000,
    label: '“Booking open now”',
    note: 'Closing card from the developer’s film: Serene Heights, booking open now.',
    chapter: 'close',
    camera: { cameraGoal: 'front' },
    frame: 'frame-48.jpg',
  },
]

/**
 * Shown beside the tour. The film is the developer's own marketing cut; its
 * captions are reproduced as titles, not as verified facts.
 */
export const TVC_SUPPLEMENTARY_NOTE =
  'Stills baked from the developer’s launch film for this demo. The film’s own captions (“21 storey”, “6 floors of retail”, “7 floors of offices”) are reproduced as titles, not as verified facts — the sanctioned drawing set in the gallery is 24 levels.'

/** Chapter of a given frame index. */
export function chapterForFrame(index: number): TvcChapter {
  let current = TVC_CHAPTERS[0]
  for (const chapter of TVC_CHAPTERS) {
    if (index >= chapter.startFrame) current = chapter
  }
  return current
}

/** Frames belonging to a chapter. */
export function framesInChapter(chapterId: TvcChapterId): number[] {
  return TVC_SHOTS.map((_, index) => index).filter(
    (index) => chapterForFrame(index).id === chapterId,
  )
}
