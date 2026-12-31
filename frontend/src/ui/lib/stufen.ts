/** Komplexitätsstufen für Spielstart und moderierte Runde */
export const STUFEN = [
  {
    id: 1,
    titleKey: 'gameSetup.complexity1Title',
    bulletsKey: ['gameSetup.complexity1Bullet1', 'gameSetup.complexity1Bullet2', 'gameSetup.complexity1Bullet3'],
    threshold: 35,
  },
  {
    id: 2,
    titleKey: 'gameSetup.complexity2Title',
    bulletsKey: ['gameSetup.complexity2Bullet1', 'gameSetup.complexity2Bullet2', 'gameSetup.complexity2Bullet3'],
    threshold: 38,
  },
  {
    id: 3,
    titleKey: 'gameSetup.complexity3Title',
    bulletsKey: ['gameSetup.complexity3Bullet1', 'gameSetup.complexity3Bullet2', 'gameSetup.complexity3Bullet3'],
    threshold: 40,
  },
  {
    id: 4,
    titleKey: 'gameSetup.complexity4Title',
    bulletsKey: ['gameSetup.complexity4Bullet1', 'gameSetup.complexity4Bullet2', 'gameSetup.complexity4Bullet3'],
    threshold: 42,
  },
] as const;
