UPDATE cbdb_certification_requirements
SET code = 'TMP-' || code
WHERE area = 'Gobernanza';
--> statement-breakpoint
WITH code_map(old_code, new_code) AS (
  VALUES
    ('GOB-08', 'GOB-01'),
    ('GOB-02', 'GOB-02'),
    ('GOB-09', 'GOB-03'),
    ('GOB-03', 'GOB-04'),
    ('GOB-04', 'GOB-05'),
    ('GOB-05', 'GOB-06'),
    ('GOB-06', 'GOB-07'),
    ('GOB-07', 'GOB-08'),
    ('GOB-10', 'GOB-09'),
    ('GOB-01', 'GOB-10'),
    ('GOB-11', 'GOB-11'),
    ('GOB-12', 'GOB-12')
)
UPDATE cbdb_certification_requirements AS requirement
SET code = code_map.new_code,
    instructions = replace(requirement.instructions, code_map.old_code, code_map.new_code),
    requested_evidence = replace(requirement.requested_evidence, code_map.old_code, code_map.new_code)
FROM code_map
WHERE requirement.area = 'Gobernanza'
  AND requirement.code = 'TMP-' || code_map.old_code;
