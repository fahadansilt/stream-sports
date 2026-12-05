import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  recordHealthObservation,
  resetHealthMonitorForTest,
} from '../server/services/healthMonitor.js';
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
  beforeEach(() => {
    resetHealthMonitorForTest();
  });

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

  it('excludes FAST highlights/news, wrong-region TNT, and offline streams in favor of live match broadcasters', () => {
    const channels = parseM3U(
      `#EXTM3U
#EXTINF:-1 tvg-id="NBCSportsNOW.us@HD" group-title="Sports",NBC Sports NOW (1080p)
https://example.com/nbcnow.m3u8
#EXTINF:-1 tvg-id="CBSSportsHQ.us@HD" group-title="Sports",CBS Sports HQ (1080p)
https://example.com/cbshq.m3u8
#EXTINF:-1 tvg-id="SkySports1.uk@HD" group-title="Sports",Sky Sports 1 (1080p)
https://example.com/sky1.m3u8
#EXTINF:-1 tvg-id="TNTSports.ar@HD" group-title="Sports",TNT Sports (Argentina) (1080p)
https://example.com/tntar.m3u8
#EXTINF:-1 tvg-id="Spiler1.hu@HD" group-title="Sports",Spiler 1 (720p)
https://example.com/spiler1.m3u8
#EXTINF:-1 tvg-id="ArenaSport1.rs@HD" group-title="Sports",Arena Sport 1 (720p)
https://example.com/arena1.m3u8
`,
      { sourceId: 'test' }
    );

    const skyDead = channels.find((c) => c.cleanName === 'Sky Sports 1')!;
    const spilerLive = channels.find((c) => c.cleanName === 'Spiler 1')!;
    const arenaLive = channels.find((c) => c.cleanName === 'Arena Sport 1')!;
    recordHealthObservation(skyDead, { online: false, latencyMs: 600, reason: 'HTTP 403' });
    recordHealthObservation(spilerLive, { online: true, latencyMs: 210 });
    recordHealthObservation(arenaLive, { online: true, latencyMs: 250 });

    const match = normalizeEspnEvent(
      {
        id: '401879213',
        date: '2026-12-05T15:00Z',
        status: { displayClock: "30'", type: { state: 'in', shortDetail: "30'" } },
        competitions: [
          {
            competitors: [
              { homeAway: 'home', score: '1', team: { displayName: 'Chelsea' } },
              { homeAway: 'away', score: '1', team: { displayName: 'Liverpool' } },
            ],
            broadcasts: [{ names: ['Peacock'] }],
          },
        ],
      },
      'eng.1',
      'English Premier League',
      'https://example.com/epl.png',
      channels
    );

    assert.ok(match);
    const names = match.suggestedChannels.map((c) => c.cleanName);
    assert.equal(names.includes('NBC Sports NOW'), false);
    assert.equal(names.includes('CBS Sports HQ'), false);
    assert.equal(names.includes('Sky Sports 1'), false);
    assert.equal(names.includes('TNT Sports (Argentina)'), false);
    assert.equal(names.includes('Spiler 1'), true);
    assert.equal(names.includes('Arena Sport 1'), true);
  });
});
