-- Read-only: petitions where one email signed more than once.
-- No names or addresses are printed.
SELECT petition_id,
       count(*)             AS signatures,
       count(DISTINCT name) AS distinct_names,
       array_agg(id ORDER BY created_at) AS signature_ids,
       min(created_at)      AS first_signed,
       max(created_at)      AS last_signed
FROM signatures
WHERE email NOT LIKE '%@deleted.refreeg.com'
GROUP BY petition_id, lower(btrim(email))
HAVING count(*) > 1
ORDER BY signatures DESC;
