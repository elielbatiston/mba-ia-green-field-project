---
paths:
  - 'nestjs-project/**/*.entity.ts'
description: 'TypeORM entity conventions for database models'
---

# Entity Rules

## Naming and Structure

- Always pass an explicit table name to `@Entity('table_name')` — do not rely on auto-generated names
- Use UUID as primary key: `@PrimaryGeneratedColumn('uuid')`
- Always include timestamp columns: `@CreateDateColumn()` and `@UpdateDateColumn()`

## Column Conventions

- Sensitive fields (passwords, tokens) must use `{ select: false }` to exclude from default queries
- Use `{ unique: true }` for naturally unique fields (email, slug), or `@Unique('NAME', ['field'])` when code depends on the constraint name (never both)
- Define explicit column types when the default mapping is ambiguous

## Relationships

- Always define both sides of a relationship (e.g., `@OneToMany` + `@ManyToOne`)
- The **inverse side** (the one without the foreign key: `@OneToMany`, or the inverse `@OneToOne`) is **lazy**: `{ lazy: true }`, typed as `Promise<T>`
- The **owning side** (the one with the foreign key) is neither lazy nor eager by default; load it with `relations: [...]`
- Prefer explicit relation loading (`relations: [...]`) — load only what each query needs
- Use eager loading only for low-cardinality, always-needed relations (e.g., `user.role`)
- Apart from inverse sides, use lazy loading only when the relation is rarely accessed and the `Promise<>` type is acceptable
- Accessing a lazy property runs a query: never read it in a loop (use `relations`), and never return an entity as an HTTP response
- Add the inverse side in the same change that creates the owning entity. Every test `DataSource` must then register all entities reachable through relations

## Schema Changes

- Never modify an entity without creating a corresponding migration
- Never use `synchronize: true` in production — only in early development if at all
- Generate migrations via TypeORM CLI, not by hand
