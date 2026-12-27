import { levels } from 'switch/run/levels'
import { baselineSource, gameSource } from 'switch/run/resources'
import { runBatch } from 'switch/run/runner'

const games = await runBatch({
  maps: levels.slice(0, 2),
  solvers: [{ id: 'sprint', source: baselineSource('sprint'), baselineGame: gameSource() }],
  concurrency: 2,
})
console.table(
  games.map(({ mapIndex, status, frames }) => ({ map: levels[mapIndex].name, status, frames })),
)
