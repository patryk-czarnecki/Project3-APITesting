const http = require('node:http');

function createPostsServer(fault = 'none') {
  const seed = { id: 1, title: 'First post', body: 'Example text', userId: 1 };
  const posts = new Map([[seed.id, seed]]);
  let nextId = 2;

  return http.createServer(async (req, res) => {
    function send(status, value) {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(value));
    }

    const match = /^\/posts(?:\/(\d+))?$/.exec(req.url);
    if (!match) return send(404, { error: 'not_found' });
    const id = match[1] && Number(match[1]);
    if (id !== undefined && !posts.has(id)) return send(404, { error: 'not_found' });

    if (req.method === 'GET') {
      if (id === undefined) return send(200, [...posts.values()]);
      const post = posts.get(id);
      return send(200, fault === 'wrong-id' && id === 1 ? { ...post, id: 999 } : post);
    }
    if (req.method === 'DELETE' && id !== undefined) {
      posts.delete(id);
      return send(200, {});
    }
    const creating = req.method === 'POST' && id === undefined;
    if (!creating && !(req.method === 'PUT' && id !== undefined)) {
      return send(405, { error: 'method_not_allowed' });
    }

    let data;
    try {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      data = JSON.parse(raw);
    } catch {
      return send(400, { error: 'invalid_json' });
    }
    if (typeof data?.title !== 'string' || !data.title.trim() ||
        typeof data.body !== 'string' || !data.body.trim() ||
        !Number.isSafeInteger(data.userId) || data.userId < 1) {
      return send(400, { error: 'invalid_post' });
    }
    const post = { id: creating ? nextId++ : id, title: data.title, body: data.body, userId: data.userId };
    posts.set(post.id, post);
    const stale = !creating && fault === 'stale-update';
    return send(creating ? 201 : 200, stale ? { ...post, title: seed.title } : post);
  });
}

module.exports = { createPostsServer };

if (require.main === module) {
  createPostsServer().listen(3131, '127.0.0.1', () => {
    console.log('Local posts fixture listening at http://127.0.0.1:3131');
  });
}
