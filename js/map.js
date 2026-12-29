// Network topologies (1280x720 logical arena) with curved fiber lanes, ingress gates, core servers, and deployment pads
(function (global) {
  'use strict';

  const WORLD_W = 1280;
  const WORLD_H = 720;

  // Safe inner bounds keep nodes clear of the top bar (y < 86) and bottom dock (y > 602)
  const MAPS = [
    {
      id: 'lvl01',
      code: 'LVL-01',
      name: 'Training Grid',
      difficulty: 'BEGINNER',
      difficultyClass: 'diff-easy',
      difficultyScale: 0.72,
      desc: 'Simple two-step layout with basic obstacles. Learn to clear hazards, move the Defender, and place Firewalls.',
      startingCredits: 220,
      maxSlots: 8,
      maxWaves: 3,
      gates: [
        { id: 'A', label: 'STEP-1A', x: 96, y: 245 },
        { id: 'B', label: 'STEP-1B', x: 96, y: 445 }
      ],
      servers: [
        { id: 'web', label: 'WEB-01', x: 1120, y: 245, maxHp: 130 },
        { id: 'auth', label: 'AUTH-01', x: 1120, y: 445, maxHp: 130 }
      ],
      paths: [
        {
          id: 'p0',
          gateId: 'A',
          serverId: 'web',
          points: [
            { x: 96, y: 245 },
            { x: 380, y: 245 },
            { x: 640, y: 245 },
            { x: 900, y: 245 },
            { x: 1120, y: 245 }
          ]
        },
        {
          id: 'p1',
          gateId: 'B',
          serverId: 'auth',
          points: [
            { x: 96, y: 445 },
            { x: 380, y: 445 },
            { x: 640, y: 445 },
            { x: 900, y: 445 },
            { x: 1120, y: 445 }
          ]
        }
      ],
      pads: [
        { x: 310, y: 175 },
        { x: 310, y: 515 },
        { x: 540, y: 345 },
        { x: 740, y: 175 },
        { x: 740, y: 515 },
        { x: 940, y: 175 },
        { x: 940, y: 345 },
        { x: 940, y: 515 }
      ]
    },
    {
      id: 'edge01',
      code: 'LVL-02',
      name: 'DMZ Perimeter',
      difficulty: 'ELEVATED',
      difficultyClass: 'diff-med',
      difficultyScale: 1.15,
      desc: 'Level 2: Dual ingress gateways branching toward 5 core servers with faster waves and patrolling drones.',
      startingCredits: 235,
      maxSlots: 10,
      maxWaves: 6,
      gates: [
        { id: 'A', label: 'INGRESS-A', x: 78, y: 225 },
        { id: 'B', label: 'INGRESS-B', x: 78, y: 470 }
      ],
      servers: [
        { id: 'web', label: 'WEB-01', x: 1140, y: 140, maxHp: 115 },
        { id: 'api', label: 'API-01', x: 1155, y: 242, maxHp: 120 },
        { id: 'auth', label: 'AUTH-01', x: 1165, y: 345, maxHp: 135 },
        { id: 'db', label: 'DATA-01', x: 1155, y: 448, maxHp: 125 },
        { id: 'vault', label: 'VAULT-01', x: 1140, y: 550, maxHp: 140 }
      ],
      // Each path connects a gate to a server through smooth control waypoints
      paths: [
        {
          id: 'p0',
          gateId: 'A',
          serverId: 'web',
          points: [
            { x: 78, y: 225 },
            { x: 255, y: 225 },
            { x: 430, y: 165 },
            { x: 640, y: 150 },
            { x: 860, y: 142 },
            { x: 1140, y: 140 }
          ]
        },
        {
          id: 'p1',
          gateId: 'A',
          serverId: 'api',
          points: [
            { x: 78, y: 225 },
            { x: 255, y: 225 },
            { x: 430, y: 240 },
            { x: 650, y: 242 },
            { x: 890, y: 242 },
            { x: 1155, y: 242 }
          ]
        },
        {
          id: 'p2',
          gateId: 'A',
          serverId: 'auth',
          points: [
            { x: 78, y: 225 },
            { x: 255, y: 225 },
            { x: 430, y: 315 },
            { x: 640, y: 345 },
            { x: 890, y: 345 },
            { x: 1165, y: 345 }
          ]
        },
        {
          id: 'p3',
          gateId: 'B',
          serverId: 'auth',
          points: [
            { x: 78, y: 470 },
            { x: 255, y: 470 },
            { x: 430, y: 375 },
            { x: 640, y: 345 },
            { x: 890, y: 345 },
            { x: 1165, y: 345 }
          ]
        },
        {
          id: 'p4',
          gateId: 'B',
          serverId: 'db',
          points: [
            { x: 78, y: 470 },
            { x: 255, y: 470 },
            { x: 430, y: 455 },
            { x: 650, y: 450 },
            { x: 890, y: 448 },
            { x: 1155, y: 448 }
          ]
        },
        {
          id: 'p5',
          gateId: 'B',
          serverId: 'vault',
          points: [
            { x: 78, y: 470 },
            { x: 255, y: 470 },
            { x: 430, y: 530 },
            { x: 640, y: 542 },
            { x: 870, y: 548 },
            { x: 1140, y: 550 }
          ]
        }
      ],
      pads: [
        { x: 205, y: 145 },
        { x: 335, y: 270 },
        { x: 335, y: 420 },
        { x: 205, y: 545 },
        { x: 525, y: 245 },
        { x: 525, y: 445 },
        { x: 645, y: 120 },
        { x: 645, y: 572 },
        { x: 755, y: 265 },
        { x: 755, y: 425 },
        { x: 965, y: 262 },
        { x: 965, y: 428 },
        { x: 1035, y: 128 },
        { x: 1035, y: 565 }
      ]
    },
    {
      id: 'core02',
      code: 'CORE-02',
      name: 'Mesh Datacenter',
      difficulty: 'ELEVATED',
      difficultyClass: 'diff-med',
      difficultyScale: 1.12,
      desc: 'Three converging ingress points feeding a central routing hub linked to 4 production servers.',
      startingCredits: 270,
      maxSlots: 12,
      gates: [
        { id: 'A', label: 'WAN-NORTH', x: 78, y: 165 },
        { id: 'B', label: 'WAN-MID', x: 78, y: 345 },
        { id: 'C', label: 'WAN-SOUTH', x: 78, y: 525 }
      ],
      servers: [
        { id: 'api', label: 'API-GW', x: 1145, y: 155, maxHp: 115 },
        { id: 'auth', label: 'AUTH-02', x: 1155, y: 282, maxHp: 120 },
        { id: 'bill', label: 'BILLING', x: 1155, y: 408, maxHp: 120 },
        { id: 'vault', label: 'VAULT', x: 1145, y: 535, maxHp: 135 }
      ],
      paths: [
        {
          id: 'p0',
          gateId: 'A',
          serverId: 'api',
          points: [
            { x: 78, y: 165 },
            { x: 300, y: 165 },
            { x: 565, y: 225 },
            { x: 830, y: 160 },
            { x: 1145, y: 155 }
          ]
        },
        {
          id: 'p1',
          gateId: 'A',
          serverId: 'auth',
          points: [
            { x: 78, y: 165 },
            { x: 260, y: 230 },
            { x: 540, y: 345 },
            { x: 835, y: 282 },
            { x: 1155, y: 282 }
          ]
        },
        {
          id: 'p2',
          gateId: 'B',
          serverId: 'auth',
          points: [
            { x: 78, y: 345 },
            { x: 310, y: 345 },
            { x: 540, y: 345 },
            { x: 835, y: 282 },
            { x: 1155, y: 282 }
          ]
        },
        {
          id: 'p3',
          gateId: 'B',
          serverId: 'bill',
          points: [
            { x: 78, y: 345 },
            { x: 310, y: 345 },
            { x: 540, y: 345 },
            { x: 835, y: 408 },
            { x: 1155, y: 408 }
          ]
        },
        {
          id: 'p4',
          gateId: 'C',
          serverId: 'bill',
          points: [
            { x: 78, y: 525 },
            { x: 260, y: 460 },
            { x: 540, y: 345 },
            { x: 835, y: 408 },
            { x: 1155, y: 408 }
          ]
        },
        {
          id: 'p5',
          gateId: 'C',
          serverId: 'vault',
          points: [
            { x: 78, y: 525 },
            { x: 300, y: 525 },
            { x: 565, y: 465 },
            { x: 830, y: 530 },
            { x: 1145, y: 535 }
          ]
        }
      ],
      pads: [
        { x: 230, y: 122 },
        { x: 230, y: 286 },
        { x: 230, y: 404 },
        { x: 230, y: 568 },
        { x: 430, y: 248 },
        { x: 430, y: 442 },
        { x: 550, y: 155 },
        { x: 550, y: 535 },
        { x: 675, y: 255 },
        { x: 675, y: 435 },
        { x: 760, y: 345 },
        { x: 965, y: 215 },
        { x: 965, y: 345 },
        { x: 965, y: 475 },
        { x: 1030, y: 120 },
        { x: 1030, y: 572 }
      ]
    },
    {
      id: 'zero03',
      code: 'ZERO-03',
      name: 'Air-Gapped Core',
      difficulty: 'CRITICAL',
      difficultyClass: 'diff-hard',
      difficultyScale: 1.32,
      desc: '4-vector perimeter siege surrounding the core mainframe cluster. Strict slot budget demands optimal synergy.',
      startingCredits: 295,
      maxSlots: 11,
      gates: [
        { id: 'A', label: 'NORTH-IN', x: 640, y: 108 },
        { id: 'B', label: 'WEST-IN', x: 82, y: 345 },
        { id: 'C', label: 'SOUTH-IN', x: 640, y: 578 },
        { id: 'D', label: 'EAST-IN', x: 1196, y: 345 }
      ],
      servers: [
        { id: 'backup', label: 'BACKUP', x: 545, y: 345, maxHp: 130 },
        { id: 'kernel', label: 'KERNEL', x: 640, y: 280, maxHp: 145 },
        { id: 'ledger', label: 'LEDGER', x: 735, y: 345, maxHp: 130 }
      ],
      paths: [
        {
          id: 'p0',
          gateId: 'A',
          serverId: 'kernel',
          points: [
            { x: 640, y: 108 },
            { x: 505, y: 155 },
            { x: 560, y: 225 },
            { x: 640, y: 280 }
          ]
        },
        {
          id: 'p1',
          gateId: 'A',
          serverId: 'ledger',
          points: [
            { x: 640, y: 108 },
            { x: 825, y: 165 },
            { x: 830, y: 270 },
            { x: 735, y: 345 }
          ]
        },
        {
          id: 'p2',
          gateId: 'B',
          serverId: 'backup',
          points: [
            { x: 82, y: 345 },
            { x: 250, y: 265 },
            { x: 395, y: 315 },
            { x: 545, y: 345 }
          ]
        },
        {
          id: 'p3',
          gateId: 'B',
          serverId: 'backup',
          points: [
            { x: 82, y: 345 },
            { x: 250, y: 425 },
            { x: 395, y: 385 },
            { x: 545, y: 345 }
          ]
        },
        {
          id: 'p4',
          gateId: 'C',
          serverId: 'backup',
          points: [
            { x: 640, y: 578 },
            { x: 470, y: 525 },
            { x: 475, y: 420 },
            { x: 545, y: 345 }
          ]
        },
        {
          id: 'p5',
          gateId: 'C',
          serverId: 'ledger',
          points: [
            { x: 640, y: 578 },
            { x: 810, y: 525 },
            { x: 805, y: 420 },
            { x: 735, y: 345 }
          ]
        },
        {
          id: 'p6',
          gateId: 'D',
          serverId: 'ledger',
          points: [
            { x: 1196, y: 345 },
            { x: 1020, y: 265 },
            { x: 880, y: 315 },
            { x: 735, y: 345 }
          ]
        },
        {
          id: 'p7',
          gateId: 'D',
          serverId: 'ledger',
          points: [
            { x: 1196, y: 345 },
            { x: 1020, y: 425 },
            { x: 880, y: 385 },
            { x: 735, y: 345 }
          ]
        }
      ],
      pads: [
        { x: 415, y: 170 },
        { x: 640, y: 195 },
        { x: 885, y: 175 },
        { x: 250, y: 345 },
        { x: 375, y: 250 },
        { x: 375, y: 445 },
        { x: 410, y: 515 },
        { x: 640, y: 410 },
        { x: 640, y: 492 },
        { x: 865, y: 515 },
        { x: 905, y: 250 },
        { x: 905, y: 445 },
        { x: 1030, y: 345 }
      ]
    }
  ];

  // Sample a polyline path with smooth Catmull-Rom interpolation and compute cumulative arc lengths
  function buildSampledPath(points, subdivisions = 22) {
    const samples = [];
    const n = points.length;
    if (n < 2) return { samples: points.slice(), lengths: [0], totalLength: 0 };

    function catmullRom(p0, p1, p2, p3, t) {
      const t2 = t * t;
      const t3 = t2 * t;
      return {
        x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3)
      };
    }

    for (let i = 0; i < n - 1; i++) {
      const p0 = points[Math.max(0, i - 1)];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[Math.min(n - 1, i + 2)];
      const steps = subdivisions;
      for (let s = 0; s < steps; s++) {
        samples.push(catmullRom(p0, p1, p2, p3, s / steps));
      }
    }
    samples.push({ x: points[n - 1].x, y: points[n - 1].y });

    const lengths = [0];
    let total = 0;
    for (let i = 1; i < samples.length; i++) {
      const dx = samples[i].x - samples[i - 1].x;
      const dy = samples[i].y - samples[i - 1].y;
      total += Math.hypot(dx, dy);
      lengths.push(total);
    }

    return { samples, lengths, totalLength: total };
  }

  function samplePointAtDistance(sampled, dist) {
    const clamped = Math.max(0, Math.min(sampled.totalLength, dist));
    const lens = sampled.lengths;
    const pts = sampled.samples;
    let lo = 0;
    let hi = lens.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (lens[mid] <= clamped) lo = mid;
      else hi = mid;
    }
    const segLen = lens[hi] - lens[lo] || 1;
    const t = (clamped - lens[lo]) / segLen;
    const x = pts[lo].x + (pts[hi].x - pts[lo].x) * t;
    const y = pts[lo].y + (pts[hi].y - pts[lo].y) * t;
    const angle = Math.atan2(pts[hi].y - pts[lo].y, pts[hi].x - pts[lo].x);
    return { x, y, angle };
  }

  global.MapData = {
    WORLD_W,
    WORLD_H,
    MAPS,
    buildSampledPath,
    samplePointAtDistance
  };
})(window);
