import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const name = process.argv[2];
if (!name) {
    console.error('用法: node scripts/generate-module.js <模块名>');
    console.error('示例: node scripts/generate-module.js post');
    process.exit(1);
}

// 把输入字符串转成驼峰命名（首字母小写）
// 支持的输入格式：daily-tasks / daily_tasks / dailyTasks / DailyTasks
const toCamelCase = (n) => {
    // 先按中划线、下划线、空格分割
    const words = n.split(/[-_\s]+/);
    // 如果输入本身是驼峰（如 dailyTasks），split 不会分割，需要按大小写再拆一次
    if (words.length === 1 && n !== n.toLowerCase() && n !== n.toUpperCase()) {
        words[0] = n.replace(/([A-Z])/g, ' $1').trim();
        const camelWords = words[0].split(/\s+/);
        return camelWords
            .map((w, i) => (i === 0 ? w.charAt(0).toLowerCase() : w.charAt(0).toUpperCase()) + w.slice(1))
            .join('');
    }
    return words
        .map((w, i) => (i === 0 ? w.charAt(0).toLowerCase() : w.charAt(0).toUpperCase()) + w.slice(1))
        .join('');
};

// 把输入字符串转成大驼峰命名（首字母大写），用于类名
const toClassName = (n) => {
    const camel = toCamelCase(n);
    return camel.charAt(0).toUpperCase() + camel.slice(1);
};

const className = toClassName(name);       // 类名：大驼峰，如 DailyTasks
const fileName = toCamelCase(name);        // 文件名：驼峰，如 dailyTasks
const routePrefix = fileName.toLowerCase(); // 路由前缀：全小写，如 dailytasks
const dir = join(process.cwd(), 'src/modules', fileName);

if (existsSync(dir)) {
    console.error(`目录已存在: ${dir}，请手动删除后再生成`);
    process.exit(1);
}

mkdirSync(dir, { recursive: true });

// dto.ts
writeFileSync(
    join(dir, `${fileName}.dto.ts`),
    `export class Create${className}Dto {}\n`,
);

// service.ts
writeFileSync(
    join(dir, `${fileName}.service.ts`),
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
    join(dir, `${fileName}.controller.ts`),
    `import { Controller, Get } from '@nestjs/common';
import { ${className}Service } from './${fileName}.service.js';

@Controller('${routePrefix}')
export class ${className}Controller {
  constructor(private readonly ${fileName}Service: ${className}Service) {}

  @Get()
  helloWorld() {
    return this.${fileName}Service.helloWorld();
  }
}
`,
);

// module.ts
writeFileSync(
    join(dir, `${fileName}.module.ts`),
    `import { Module } from '@nestjs/common';
import { ${className}Controller } from './${fileName}.controller.js';
import { ${className}Service } from './${fileName}.service.js';

@Module({
  controllers: [${className}Controller],
  providers: [${className}Service],
})
export class ${className}Module {}
`,
);

console.log(`✅ 模块 ${fileName} 已生成:`);
console.log(`src/modules/${fileName}/${fileName}.dto.ts`);
console.log(`src/modules/${fileName}/${fileName}.service.ts`);
console.log(`src/modules/${fileName}/${fileName}.controller.ts`);
console.log(`src/modules/${fileName}/${fileName}.module.ts`);
console.log('');
console.log(`⚠️记得在 app.module.ts 的 imports 里加上 ${className}Module`);