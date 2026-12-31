import assert from 'node:assert/strict'
import test from 'node:test'
import { buildRequest } from '../src/runner.ts'

const proto = {
  type: 'proto',
  attrs: { fileName: 'user.proto', filePath: 'grpc/user.proto', packageName: 'demo', selectedService: 'Users', selectedMethod: 'Get', callType: 'unary' },
}
const socket = (url, ...content) => ({ type: 'socket-request', content: [{ type: 'surl', content: url }, ...content] })
const json = body => ({ type: 'json_body', attrs: { body, contentType: 'json' } })

test('a gRPC request carries the JSON body as its message', () => {
  const request = buildRequest([socket('grpc://localhost:50051', proto), json('{"id": "{{ID}}"}')])

  assert.equal(request.body, '{"id": "{{ID}}"}')
  assert.deepEqual(request.grpc, {
    protoFilePath: 'grpc/user.proto', service: 'Users', method: 'Get', package: 'demo', callType: 'unary', payload: '{"id": "{{ID}}"}',
  })
})

test('a gRPC request without a JSON body has an empty message, so the method is still called', () => {
  const request = buildRequest([socket('grpcs://localhost', proto)])

  assert.equal(request.body, '')
  assert.equal(request.grpc.payload, '')
})

test('a URL that is a variable is a gRPC request when the block has a proto', () => {
  const request = buildRequest([socket('{{HOST}}', proto), json('{}')])

  assert.equal(request.method, 'GRPC')
  assert.equal(request.grpc.payload, '{}')
})

test('a URL that is a variable is still a WebSocket request without a proto', () => {
  assert.equal(buildRequest([socket('{{HOST}}')]).method, 'WS')
})

test('without a proto block there is no gRPC config', () => {
  assert.equal(buildRequest([socket('grpc://localhost:50051'), json('{}')]).grpc, undefined)
})

const cell = text => ({ type: 'tableCell', content: [{ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }] })
const row = (key, value, attrs = {}) => ({ type: 'tableRow', attrs, content: [cell(key), cell(value)] })

test('headers are read from the table the runner parses', () => {
  const headers = {
    type: 'headers-table',
    content: [{ type: 'table', content: [
      row('authorization', 'Bearer {{TOKEN}}'),
      row('x-off', '1', { disabled: true }),
      row('x-maybe', '{{MAYBE}}', { omitIfUnresolved: true }),
      row('', 'no name'),
    ] }],
  }
  for (const url of ['grpc://localhost', 'wss://localhost']) {
    assert.deepEqual(buildRequest([socket(url), headers]).headers, [
      { key: 'authorization', value: 'Bearer {{TOKEN}}', enabled: true, omitIfUnresolved: false },
      { key: 'x-maybe', value: '{{MAYBE}}', enabled: true, omitIfUnresolved: true },
    ])
  }
})

test('headers are still read from the compact table older runners pass', () => {
  const headers = { type: 'headers-table', content: [{ type: 'table', rows: [{ attrs: {}, row: ['a', '1'] }, { attrs: { disabled: true }, row: ['b', '2'] }] }] }
  assert.deepEqual(buildRequest([socket('ws://localhost'), headers]).headers.map(h => [h.key, h.value]), [['a', '1']])
})

test('a WebSocket request does not take a body', () => {
  const request = buildRequest([socket('wss://localhost', proto), json('{}')])

  assert.equal(request.body, undefined)
  assert.equal(request.grpc.payload, undefined)
})
