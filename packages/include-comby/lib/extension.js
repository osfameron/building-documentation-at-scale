'use strict'
const { execFileSync } = require('node:child_process')
const { extname } = require('node:path');

// see https://docs.antora.org/antora/latest/extend/extension-use-cases/#audit-includes

module.exports.register = (registry, context) => {
  registry.$groups().$store('include-comby', toProc(createExtensionGroup(context)))
  return registry
}

function createExtensionGroup ({ contentCatalog, file }) {
  return function () {
    this.includeProcessor(function () {
      this.prefer()
      this.process((doc, reader, target, attrs) => {
        console.log({target, attrs})
        const cursor = reader.$cursor_at_prev_line()
        const from = cursor.file?.src || file.src
        this.logger ??= require('@antora/logger')('asciidoctor')
        const resource = contentCatalog.resolveResource(target, from)

        // this.logger.info({ file: resource.src, stack: [{ file: from, line: cursor.lineno }] }, `include: ${target}`)

        const delegate = doc
          .getExtensions()
          .getIncludeProcessors()
          .find((it) => it.instance !== this && it.instance.handles(target))

        const original = reader.pushInclude

        try {
          reader.pushInclude = makePushInclude(original, extractWithComby, attrs)
          
          // process_method has no return value
          return delegate.process_method['$[]'](doc, reader, target, global.Opal.hash(attrs))
        }
        finally {
          reader.pushInclude = original
        }
      })
    })
  }
}

function extractWithComby (source, path, attrs) {
  const pattern = attrs.comby
  if (! pattern) return source

  const matcher = attrs['matcher'] || extname(path)

  const output = execFileSync('comby', [
    pattern,
    '', // rewrite template
    '-stdin',
    '-matcher', matcher,
    '-match-only',
    '-json-lines',
  ], {
    input: source,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  })
  const json = JSON.parse(output)
  const extracted = json.matches.map((m) => {
    const indent = m.range.start.column - 1
    return (' '.repeat(indent)) + m.matched
  })
  console.dir({extracted, json, output}, {depth: 5})
  // process.exit(1)
  return extracted.join('\n')
}

function makePushInclude (orig, transform, attrs) {
  return function (data, file, path, line, attributes) {
    console.log({data, file, path, line, attrs, attributes},)

    const source = Array.isArray(data) ? data.join('\n') : data
    console.log(source, attrs)
    const transformed = transform(source, path, attrs)

    return orig.call(
      this, transformed, file, path, line, attributes
    )
  }
}

function toProc (fn) {
  return Object.defineProperty(fn, '$$arity', { value: fn.length })
}
