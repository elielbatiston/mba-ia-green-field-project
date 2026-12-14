// Applies the Swagger CLI plugin under ts-jest, with the options of `nest build`,
// so the e2e OpenAPI document matches the exported one.
const plugin = require('@nestjs/swagger/plugin');
const { options } = require('../nest-cli.json').compilerOptions.plugins.find(
  ({ name }) => name === '@nestjs/swagger',
);

module.exports.name = 'nestjs-swagger-transformer';
// Part of the Jest cache key: changes with the options.
module.exports.version = JSON.stringify(options);
module.exports.factory = (compiler) => plugin.before(options, compiler.program);
