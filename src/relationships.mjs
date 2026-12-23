export function relationships(documents) {
  const groups = new Map()
  for (const doc of documents) {
    for (const { topic, environment, role } of doc.events) {
      const key = JSON.stringify([topic, environment])
      if (!groups.has(key)) groups.set(key, { topic, environment, producers: [], consumers: [] })
      const ids = groups.get(key)[role + 's']
      if (!ids.includes(doc.id)) ids.push(doc.id)
    }
  }
  return [...groups.values()].map(group => ({
    ...group, unresolved: !group.producers.length || !group.consumers.length
  }))
}
