import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectOf, mergeCrossposts } from './projects.mjs';
import { bodyText } from './text.mjs';

test('only reviewed resource fields go into the public page and text', () => {
  const source = { label: 'Read the transcript', url: 'https://example.org/doc#heading' };
  const project = projectOf({ project: { resources: [{ ...source, evidence: 'private' }], paragraphs: ['How it started.'], notes: 'private' } });
  assert.deepEqual(project.resources, [source]);
  assert.equal(bodyText({project}), 'Read the transcript — https://example.org/doc#heading\n\nHow it started.');
  for (const url of ['javascript:alert(1)', 'https://token@example.org']) {
    assert.throws(() => projectOf({ project: { resources: [{ ...source, url }] } }));
  }
});
test('a crosspost keeps incoming links without copying the other post', () => {
  const works = [{ id: 'a', links: [] }, { id: 'b', links: [] }, { id: 'c', links: [{ to: 'b' }] }];
  const aliases = mergeCrossposts(works, new Map([['b', {mergeInto: 'a'}]]));
  assert.equal(aliases.get('b'), 'a');
  assert.deepEqual(works.map(w => w.id), ['a','c']);
  assert.equal(works[1].links[0].to, 'a');
  assert.throws(() => mergeCrossposts(works, new Map([['c', {mergeInto: 'missing'}]])));
});
test('call summaries are anonymous unless the exact credit is approved', () => {
  const project = {generated:true, takeaways:['Start with access.']};
  const text = bodyText({project: projectOf({project})});
  assert.match(text, /From a private conversation\nAI-generated summary of Alejo’s notes\n- Start with access/);
  assert.throws(() => projectOf({project: {...project, takeaways:['I would start with access.']}}));
  assert.throws(() => projectOf({project: {...project, generated:false}}));
  project.conversationWith = 'A. Example';
  assert.throws(() => projectOf({project}));
  const named = projectOf({project, attributionApproval:'approved for a wide audience', keep_names:['A. Example']});
  assert.match(bodyText({project:named}), /From a conversation with A. Example/);
  assert.doesNotMatch(JSON.stringify(named), /wide audience/);
});
