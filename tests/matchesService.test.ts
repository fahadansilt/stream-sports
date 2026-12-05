import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseM3U } from '../server/services/m3uParser.js';
import { normalizeEspnEvent } from '../server/services/matchesService.js';

const MOCK_CHANNELS = parseM3U(
  `#EXTM3U
#EXTINF:-1 tvg-id="beINSports1.fr@HD" group-title="Sports",beIN Sports 1 France (1080p)
https://example.com/bein1.m3u8
#EXTINF:-1 tvg-id="CBSSportsGolazo.us@HD" group-title="Sports",CBS Sports Golazo Network (720p)
https://example.com/golazo.m3u8
#EXTINF:-1 tvg-id="ArenaSport1.rs@HD" group-title="Sports",Arena Sport 1 (1080p)
https://example.com/arena1.m3u8
`,
  { sourceId: 'test' }
);

describe('normalizeEspnEvent & telecaster matching', () => {
  it('normalizes live football fixture and matches telecasters to IPTV channels', () => {
    const mockEvent = {
      id: '740821',
      date: '2026-12-05T15:00Z',
      status: {
        displayClock: "67'",
        type: { state: 'in', shortDetail: "67'" },
      },
      competitions: [
        {
          venue: { fullName: 'Stamford Bridge' },
          competitors: [
            {
              homeAway: 'home',
              score: '2',
              team: {
                displayName: 'Chelsea',
                shortDisplayName: 'Chelsea',
                logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/363.png',
              },
            },
            {
              homeAway: 'away',
              score: '1',
              team: {
                displayName: 'Liverpool',
                shortDisplayName: 'Liverpool',
                logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/364.png',
              },
            },
          ],
          broadcasts: [{ names: ['NBC', 'Peacock'] }],
          geoBroadcasts: [{ region: 'us', media: { shortName: 'beIN SPORTS' } }],
        },
      ],
    };

    const match = normalizeEspnEvent(
      mockEvent,
      'eng.1',
      'English Premier League',
      'https://example.com/epl.png',
      MOCK_CHANNELS
    );

    assert.ok(match);
    assert.equal(match.status, 'live');
    assert.equal(match.clock, "67'");
    assert.equal(match.homeTeam.score, '2');
    assert.equal(match.awayTeam.score, '1');
    assert.equal(match.venue, 'Stamford Bridge');

    const beinTelecaster = match.telecasters.find(
      (t) => t.name.toLowerCase() === 'bein sports'
    );
    assert.ok(beinTelecaster);
    assert.equal(beinTelecaster.type, 'feed');
    assert.equal(
      beinTelecaster.matchedChannels.some((c) => c.cleanName.includes('beIN Sports 1 France')),
      true
    );

    assert.ok(match.suggestedChannels.length > 0);
  });
});
