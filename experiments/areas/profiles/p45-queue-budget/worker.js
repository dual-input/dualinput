// p45: does each run of a queue's consumer get its own 50 calls on the Workers Free plan?
// GET /run makes 45 calls itself, then queues three steps: two that make 45 calls each and one
// that tries 55. If each consumer run has its own budget, the first two finish and the third
// fails at its 51st call. Each run logs one line of JSON, which `wrangler tail` shows.

const TARGET = "https://example.com/"

async function calls(count) {
  let made = 0
  try {
    for (; made < count; made++) await (await fetch(TARGET)).arrayBuffer()
    return { made }
  } catch (error) {
    return { made, error: String(error) }
  }
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== "/run") return new Response("GET /run", { status: 404 })
    const own = await calls(45)
    await env.STEPS.sendBatch([{ body: { id: "a", count: 45 } }, { body: { id: "b", count: 45 } }, { body: { id: "c", count: 55 } }])
    console.log(JSON.stringify({ p45: "producer", tried: 45, ...own }))
    return Response.json({ producer: own })
  },

  async queue(batch) {
    for (const message of batch.messages) {
      const result = await calls(message.body.count)
      console.log(JSON.stringify({ p45: "step", id: message.body.id, tried: message.body.count, ...result }))
      message.ack()
    }
  },
}
