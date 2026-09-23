import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const name = process.argv[2];
if (!name) {
    console.error('用法: node scripts/generate-module.js <模块名>');
    console.error('示例: node scripts/generate-module.js post');
    process.exit(1);
}

const toClassName = (n) =>
    n.split(/[-_]/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('');

const className = toClassName(name);
const lowerName = name.toLowerCase();
const dir = join(process.cwd(), 'src/modules', lowerName);

if (existsSync(dir)) {
    console.error(`目录已存在: ${dir}，请手动删除后再生成`);
    process.exit(1);
}

mkdirSync(dir, { recursive: true });

// dto.ts
writeFileSync(
    join(dir, `${lowerName}.dto.ts`),
    `export class Create${className}Dto {}\n`,
);

// service.ts
writeFileSync(
    join(dir, `${lowerName}.service.ts`),
`import { Injectable } from '@nestjs/common';

@Injectable()
export class ${className}Service {
  helloWorld(): string {
    return 'Hello World!';
  }
}
`,
);

// controller.ts
writeFileSync(
    join(dir, `${lowerName}.controller.ts`),
    `import { Controller, Get } from '@nestjs/common';
import { ${className}Service } from './${lowerName}.service.js';

@Controller('${lowerName}')
export class ${className}Controller {
  constructor(private readonly ${lowerName}Service: ${className}Service) {}

  @Get()
  helloWorld() {
    return this.${lowerName}Service.helloWorld();
  }
}
`,
);

// module.ts
writeFileSync(
    join(dir, `${lowerName}.module.ts`),
    `import { Module } from '@nestjs/common';
import { ${className}Controller } from './${lowerName}.controller.js';
import { ${className}Service } from './${lowerName}.service.js';

@Module({
  controllers: [${className}Controller],
  providers: [${className}Service],
})
export class ${className}Module {}
`,
);

console.log(`✅ 模块 ${lowerName} 已生成:`);
console.log(`src/modules/${lowerName}/${lowerName}.dto.ts`);
console.log(`src/modules/${lowerName}/${lowerName}.service.ts`);
console.log(`src/modules/${lowerName}/${lowerName}.controller.ts`);
console.log(`src/modules/${lowerName}/${lowerName}.module.ts`);
console.log('');
console.log(`⚠️记得在 app.module.ts 的 imports 里加上 ${className}Module`);