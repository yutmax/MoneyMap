-- Категория «Чаевые» (tips) появилась в каталоге после выпуска. Новым
-- пользователям её заводит первичная настройка, а тем, кто прошёл её раньше,
-- она добавляется здесь — тем же ключом и порядком, что в каталоге. Повтор
-- безвреден: пару (user_id, default_key) держит уникальный индекс.
INSERT INTO "categories" ("user_id", "kind", "default_key", "sort_order")
SELECT DISTINCT "user_id", 'expense'::"category_kind", 'tips', 85
FROM "categories"
ON CONFLICT ("user_id", "default_key") DO NOTHING;
