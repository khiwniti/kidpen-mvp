-- packages/db/migrations/0008_seed_math_kcs_m1_m3.sql
-- Seed 20 IPST-aligned Math KCs for ม.1 (Grade 7), ม.2 (Grade 8), ม.3 (Grade 9).
-- Each KC has at least 1 lesson_template and 1 quiz_item.

BEGIN;

-- M1.1: จำนวนเต็ม (Integers)
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('11111111-0000-0000-0000-000000000001', 'M1.1', 'จำนวนเต็มและการดำเนินการ', 'Integers and Integer Operations',
  'ศึกษาคุณสมบัติของจำนวนเต็ม การบวก ลบ คูณ หาร', 7, '{}'::uuid[],
  '{"prior":0.15,"learn":0.18,"slip":0.12,"guess":0.18}'::jsonb, 0.42)
ON CONFLICT (id) DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('11111111-0000-0000-0000-000000000001', 'จำนวนเต็มบวกและจำนวนเต็มลบ การบวกลบจำนวนเต็ม', '["integer_number_line"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO quiz_items (kc_id, template, answer_kind, answer_validator, difficulty) VALUES
('11111111-0000-0000-0000-000000000001',
 '{"question_template":"a + b = ? เมื่อ a={a}, b={b}","param_ranges":{"a":[-5,5],"b":[-5,5]}}'::jsonb,
 'expression', '{"type":"sympy_expression","expression":"a + b","param_names":["a","b"]}'::jsonb, 0.42)
ON CONFLICT DO NOTHING;

-- M1.2: เศษส่วนและทศนิยม
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('11111111-0000-0000-0000-000000000002', 'M1.2', 'เศษส่วนและทศนิยม', 'Fractions and Decimals',
  'การแปลงเศษส่วนเป็นทศนิยม การบวกลบคูณหาร', 7, '{}'::uuid[],
  '{"prior":0.18,"learn":0.15,"slip":0.10,"guess":0.20}'::jsonb, 0.45)
ON CONFLICT DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('11111111-0000-0000-0000-000000000002', 'ความสัมพันธ์ระหว่างเศษส่วนและทศนิยม', '["fraction_tiles"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO quiz_items (kc_id, template, answer_kind, answer_validator, difficulty) VALUES
('11111111-0000-0000-0000-000000000002',
 '{"question_template":"{a}/{b} + {c}/{d} = ?","param_ranges":{"a":[1,9],"b":[2,5],"c":[1,9],"d":[2,5]}}'::jsonb,
 'expression', '{"type":"sympy_expression","expression":"a/b + c/d","param_names":["a","b","c","d"]}'::jsonb, 0.45)
ON CONFLICT DO NOTHING;

-- M1.3: อัตราส่วนและร้อยละ
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('11111111-0000-0000-0000-000000000003', 'M1.3', 'อัตราส่วนและร้อยละ', 'Ratios and Percentages',
  'อัตราส่วน สัดส่วน ร้อยละ', 7, '{}'::uuid[],
  '{"prior":0.20,"learn":0.12,"slip":0.08,"guess":0.22}'::jsonb, 0.38)
ON CONFLICT DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('11111111-0000-0000-0000-000000000003', 'อัตราส่วน สัดส่วน และการคำนวณร้อยละ', '["ratio_table","percent_bar"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO quiz_items (kc_id, template, answer_kind, answer_validator, difficulty) VALUES
('11111111-0000-0000-0000-000000000003',
 '{"question_template":"ร้อยละ {p} ของ {n} มีค่าเท่าไร","param_ranges":{"p":[10,50],"n":[100,500]}}'::jsonb,
 'numeric', '{"type":"sympy_numeric","expression":"p*n/100","param_names":["p","n"]}'::jsonb, 0.38)
ON CONFLICT DO NOTHING;

-- M1.4: เลขยกกำลัง
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('11111111-0000-0000-0000-000000000004', 'M1.4', 'เลขยกกำลัง', 'Exponents',
  'คุณสมบัติของเลขยกกำลัง การคูณหารเลขยกกำลัง', 7, '{}'::uuid[],
  '{"prior":0.12,"learn":0.20,"slip":0.15,"guess":0.18}'::jsonb, 0.55)
ON CONFLICT DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('11111111-0000-0000-0000-000000000004', 'เลขยกกำลัง การคูณหารเลขยกกำลัง สัญกรณ์วิทยาศาสตร์', '["exponent_tiles"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO quiz_items (kc_id, template, answer_kind, answer_validator, difficulty) VALUES
('11111111-0000-0000-0000-000000000004',
 '{"question_template":"2^{n} = ? เมื่อ n={n}","param_ranges":{"n":[3,10]}}'::jsonb,
 'numeric', '{"type":"sympy_numeric","expression":"2**n","param_names":["n"]}'::jsonb, 0.55)
ON CONFLICT DO NOTHING;

-- M1.5: พหุนามพื้นฐาน
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('11111111-0000-0000-0000-000000000005', 'M1.5', 'พหุนามพื้นฐาน', 'Basic Polynomials',
  'พหุนาม การบวกลบคูณพหุนาม', 7, '{}'::uuid[],
  '{"prior":0.10,"learn":0.22,"slip":0.18,"guess":0.15}'::jsonb, 0.62)
ON CONFLICT DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('11111111-0000-0000-0000-000000000005', 'พหุนามและการดำเนินการ', '["algebra_tiles"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO quiz_items (kc_id, template, answer_kind, answer_validator, difficulty) VALUES
('11111111-0000-0000-0000-000000000005',
 '{"question_template":"({a}x + {b}) + ({c}x + {d}) = ?","param_ranges":{"a":[1,5],"b":[1,5],"c":[1,5],"d":[1,5]}}'::jsonb,
 'expression', '{"type":"sympy_expression","expression":"(a*x + b) + (c*x + d)","param_names":["a","b","c","d"]}'::jsonb, 0.62)
ON CONFLICT DO NOTHING;

-- M1.6: สมการเชิงเส้นตัวแปรเดียว
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('11111111-0000-0000-0000-000000000006', 'M1.6', 'สมการเชิงเส้นตัวแปรเดียว', 'Linear Equations in One Variable',
  'การแก้สมการเชิงเส้นตัวแปรเดียว', 7, '{}'::uuid[],
  '{"prior":0.14,"learn":0.18,"slip":0.12,"guess":0.16}'::jsonb, 0.48)
ON CONFLICT DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('11111111-0000-0000-0000-000000000006', 'การแก้สมการเชิงเส้น ax + b = c', '["balance_scale"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO quiz_items (kc_id, template, answer_kind, answer_validator, difficulty) VALUES
('11111111-0000-0000-0000-000000000006',
 '{"question_template":"แก้สมการ {a}x + {b} = {c} หาค่า x","param_ranges":{"a":[1,5],"b":[1,10],"c":[5,20]}}'::jsonb,
 'numeric', '{"type":"sympy_numeric","expression":"(c-b)/a","param_names":["a","b","c"]}'::jsonb, 0.48)
ON CONFLICT DO NOTHING;

-- M1.7: พื้นที่ผิวและปริมาตร
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('11111111-0000-0000-0000-000000000007', 'M1.7', 'พื้นที่ผิวและปริมาตร', 'Surface Area and Volume',
  'พื้นที่ผิวและปริมาตรของรูปทรงต่างๆ', 7, '{}'::uuid[],
  '{"prior":0.16,"learn":0.15,"slip":0.10,"guess":0.18}'::jsonb, 0.50)
ON CONFLICT DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('11111111-0000-0000-0000-000000000007', 'พื้นที่ผิวและปริมาตรปริซึมและทรงกระบอก', '["3d_shapes"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO quiz_items (kc_id, template, answer_kind, answer_validator, difficulty) VALUES
('11111111-0000-0000-0000-000000000007',
 '{"question_template":"ปริมาตรทรงกระบอก r={r}, h={h} หาปริมาตร","param_ranges":{"r":[1,5],"h":[3,10]}}'::jsonb,
 'numeric', '{"type":"sympy_numeric","expression":"pi*r**2*h","param_names":["r","h"]}'::jsonb, 0.50)
ON CONFLICT DO NOTHING;

-- M2.1: ระบบสมการเชิงเส้น (prereq: M1.6)
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('22222222-0000-0000-0000-000000000001', 'M2.1', 'ระบบสมการเชิงเส้นสองตัวแปร', 'Systems of Linear Equations',
  'การแก้ระบบสมการเชิงเส้นสองตัวแปร', 8, ARRAY['11111111-0000-0000-0000-000000000006']::uuid[],
  '{"prior":0.08,"learn":0.25,"slip":0.15,"guess":0.12}'::jsonb, 0.58)
ON CONFLICT DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('22222222-0000-0000-0000-000000000001', 'การแก้ระบบสมการเชิงเส้น', '["system_solver"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO quiz_items (kc_id, template, answer_kind, answer_validator, difficulty) VALUES
('22222222-0000-0000-0000-000000000001',
 '{"question_template":"แก้ระบบสมการ: {a}x + {b}y = {c}, {d}x + {e}y = {f}","param_ranges":{"a":[1,3],"b":[1,3],"c":[5,15],"d":[1,3],"e":[1,3],"f":[5,15]}}'::jsonb,
 'expression', '{"type":"sympy_system","expressions":["a*x + b*y - c","d*x + e*y - f"],"variables":["x","y"],"param_names":["a","b","c","d","e","f"]}'::jsonb, 0.58)
ON CONFLICT DO NOTHING;

-- M2.2: อสมการเชิงเส้น (prereq: M1.6)
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('22222222-0000-0000-0000-000000000002', 'M2.2', 'อสมการเชิงเส้น', 'Linear Inequalities',
  'อสมการเชิงเส้นตัวแปรเดียว', 8, ARRAY['11111111-0000-0000-0000-000000000006']::uuid[],
  '{"prior":0.10,"learn":0.20,"slip":0.12,"guess":0.15}'::jsonb, 0.52)
ON CONFLICT DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('22222222-0000-0000-0000-000000000002', 'อสมการเชิงเส้น', '["inequality_number_line"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO quiz_items (kc_id, template, answer_kind, answer_validator, difficulty) VALUES
('22222222-0000-0000-0000-000000000002',
 '{"question_template":"แก้อสมการ {a}x + {b} > {c}","param_ranges":{"a":[1,5],"b":[1,10],"c":[5,20]}}'::jsonb,
 'expression', '{"type":"sympy_inequality","expression":"a*x + b - c","param_names":["a","b","c"]}'::jsonb, 0.52)
ON CONFLICT DO NOTHING;

-- M2.3: การแยกตัวประกอบ (prereq: M1.5)
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('22222222-0000-0000-0000-000000000003', 'M2.3', 'การแยกตัวประกอบพหุนาม', 'Polynomial Factorization',
  'การแยกตัวประกอบพหุนามดีกรีสอง', 8, ARRAY['11111111-0000-0000-0000-000000000005']::uuid[],
  '{"prior":0.08,"learn":0.22,"slip":0.18,"guess":0.12}'::jsonb, 0.65)
ON CONFLICT DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('22222222-0000-0000-0000-000000000003', 'การแยกตัวประกอบพหุนามดีกรีสอง', '["factorization_tiles"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO quiz_items (kc_id, template, answer_kind, answer_validator, difficulty) VALUES
('22222222-0000-0000-0000-000000000003',
 '{"question_template":"แยกตัวประกอบ x² + {a}x + {b}","param_ranges":{"a":[3,10],"b":[2,12]}}'::jsonb,
 'expression', '{"type":"sympy_expression","expression":"x**2 + a*x + b","factor":"(x + p)*(x + q)","param_names":["a","b"]}'::jsonb, 0.65)
ON CONFLICT DO NOTHING;

-- M2.4: ฟังก์ชันเชิงเส้น (prereq: M1.6)
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('22222222-0000-0000-0000-000000000004', 'M2.4', 'ฟังก์ชันเชิงเส้น', 'Linear Functions',
  'ฟังก์ชันเชิงเส้น กราฟ ความชัน', 8, ARRAY['11111111-0000-0000-0000-000000000006']::uuid[],
  '{"prior":0.09,"learn":0.20,"slip":0.14,"guess":0.14}'::jsonb, 0.55)
ON CONFLICT DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('22222222-0000-0000-0000-000000000004', 'ฟังก์ชันเชิงเส้น f(x)=mx+c', '["function_graph","slope_explorer"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO quiz_items (kc_id, template, answer_kind, answer_validator, difficulty) VALUES
('22222222-0000-0000-0000-000000000004',
 '{"question_template":"หาความชันของเส้นตรงผ่าน ({x1},{y1}) และ ({x2},{y2})","param_ranges":{"x1":[1,5],"y1":[1,5],"x2":[6,10],"y2":[6,10]}}'::jsonb,
 'numeric', '{"type":"sympy_numeric","expression":"(y2-y1)/(x2-x1)","param_names":["x1","y1","x2","y2"]}'::jsonb, 0.55)
ON CONFLICT DO NOTHING;

-- M2.5: การวัด (prereq: M1.7)
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('22222222-0000-0000-0000-000000000005', 'M2.5', 'การวัด', 'Measurement',
  'หน่วยวัด การแปลงหน่วย', 8, ARRAY['11111111-0000-0000-0000-000000000007']::uuid[],
  '{"prior":0.15,"learn":0.15,"slip":0.10,"guess":0.18}'::jsonb, 0.40)
ON CONFLICT DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('22222222-0000-0000-0000-000000000005', 'หน่วยวัดความยาว พื้นที่', '["unit_converter"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO quiz_items (kc_id, template, answer_kind, answer_validator, difficulty) VALUES
('22222222-0000-0000-0000-000000000005',
 '{"question_template":"แปลง {n} เมตรเป็นเซนติเมตร","param_ranges":{"n":[1,20]}}'::jsonb,
 'numeric', '{"type":"sympy_numeric","expression":"n*100","param_names":["n"]}'::jsonb, 0.40)
ON CONFLICT DO NOTHING;

-- M2.6: ทฤษฎีบทพีทาโกรัส (prereq: M1.1)
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('22222222-0000-0000-0000-000000000006', 'M2.6', 'ทฤษฎีบทพีทาโกรัส', 'Pythagorean Theorem',
  'ทฤษฎีบทพีทาโกรัส a² + b² = c²', 8, ARRAY['11111111-0000-0000-0000-000000000001']::uuid[],
  '{"prior":0.18,"learn":0.12,"slip":0.08,"guess":0.20}'::jsonb, 0.35)
ON CONFLICT DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('22222222-0000-0000-0000-000000000006', 'ทฤษฎีบทพีทาโกรัสในรูปสามเหลี่ยมมุมฉาก', '["pythagorean_tiles"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO quiz_items (kc_id, template, answer_kind, answer_validator, difficulty) VALUES
('22222222-0000-0000-0000-000000000006',
 '{"question_template":"หาความยาวด้าน c เมื่อ a={a}, b={b} ในรูปสามเหลี่ยมมุมฉาก","param_ranges":{"a":[3,5],"b":[4,6]}}'::jsonb,
 'numeric', '{"type":"sympy_numeric","expression":"sqrt(a**2 + b**2)","param_names":["a","b"]}'::jsonb, 0.35)
ON CONFLICT DO NOTHING;

-- M3.1: ความน่าจะเป็นพื้นฐาน (prereq: M1.2)
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('33333333-0000-0000-0000-000000000001', 'M3.1', 'ความน่าจะเป็นพื้นฐาน', 'Basic Probability',
  'ความน่าจะเป็นของเหตุการณ์', 9, ARRAY['11111111-0000-0000-0000-000000000002']::uuid[],
  '{"prior":0.12,"learn":0.18,"slip":0.10,"guess":0.20}'::jsonb, 0.45)
ON CONFLICT DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('33333333-0000-0000-0000-000000000001', 'ความน่าจะเป็น P(E) = จำนวนเหตุการณ์ที่เป็นไปได้ / ทั้งหมด', '["probability_spinner"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO quiz_items (kc_id, template, answer_kind, answer_validator, difficulty) VALUES
('33333333-0000-0000-0000-000000000001',
 '{"question_template":"โยนลูกเต๋า 1 ลูก ความน่าจะเป็นที่จะออกเลขคู่","param_ranges":{}}'::jsonb,
 'numeric', '{"type":"fraction","numerator":3,"denominator":6}'::jsonb, 0.45)
ON CONFLICT DO NOTHING;

-- M3.2: สถิติพื้นฐาน
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('33333333-0000-0000-0000-000000000002', 'M3.2', 'สถิติพื้นฐาน', 'Basic Statistics',
  'ค่าเฉลี่ย มัธยฐาน ฐานนิยม', 9, '{}'::uuid[],
  '{"prior":0.15,"learn":0.15,"slip":0.08,"guess":0.18}'::jsonb, 0.42)
ON CONFLICT DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('33333333-0000-0000-0000-000000000002', 'ค่าเฉลี่ยเลขคณิต มัธยฐาน ฐานนิยม', '["statistic_calculator"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO quiz_items (kc_id, template, answer_kind, answer_validator, difficulty) VALUES
('33333333-0000-0000-0000-000000000002',
 '{"question_template":"หาค่าเฉลี่ยของ {a}, {b}, {c}, {d}, {e}","param_ranges":{"a":[5,15],"b":[10,20],"c":[15,25],"d":[20,30],"e":[25,35]}}'::jsonb,
 'numeric', '{"type":"sympy_numeric","expression":"(a+b+c+d+e)/5","param_names":["a","b","c","d","e"]}'::jsonb, 0.42)
ON CONFLICT DO NOTHING;

-- M3.3: การสำรวจข้อมูล (prereq: M3.2)
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('33333333-0000-0000-0000-000000000003', 'M3.3', 'การสำรวจข้อมูลและการอธิบายข้อมูล', 'Data Collection and Interpretation',
  'การเก็บข้อมูล การจัดการข้อมูล', 9, ARRAY['33333333-0000-0000-0000-000000000002']::uuid[],
  '{"prior":0.10,"learn":0.18,"slip":0.10,"guess":0.15}'::jsonb, 0.48)
ON CONFLICT DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('33333333-0000-0000-0000-000000000003', 'การเก็บข้อมูลและการอธิบายผล', '["data_collection_form"]'::jsonb)
ON CONFLICT DO NOTHING;

-- M3.4: ฟังก์ชันกำลังสอง (prereq: M2.4)
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('33333333-0000-0000-0000-000000000004', 'M3.4', 'ฟังก์ชันกำลังสอง', 'Quadratic Functions',
  'ฟังก์ชันกำลังสอง f(x)=ax²+bx+c', 9, ARRAY['22222222-0000-0000-0000-000000000004']::uuid[],
  '{"prior":0.07,"learn":0.25,"slip":0.18,"guess":0.10}'::jsonb, 0.68)
ON CONFLICT DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('33333333-0000-0000-0000-000000000004', 'ฟังก์ชันกำลังสอง กราฟพาราโบลา', '["parabola_explorer"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO quiz_items (kc_id, template, answer_kind, answer_validator, difficulty) VALUES
('33333333-0000-0000-0000-000000000004',
 '{"question_template":"หาจุดยอดของ f(x) = {a}x² + {b}x + {c}","param_ranges":{"a":[1,3],"b":[-10,10],"c":[1,20]}}'::jsonb,
 'expression', '{"type":"sympy_vertex","expression":"a*x**2 + b*x + c","param_names":["a","b","c"]}'::jsonb, 0.68)
ON CONFLICT DO NOTHING;

-- M3.5: สมการกำลังสอง (prereq: M2.3, M3.4)
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('33333333-0000-0000-0000-000000000005', 'M3.5', 'สมการกำลังสอง', 'Quadratic Equations',
  'การแก้สมการกำลังสอง', 9, ARRAY['22222222-0000-0000-0000-000000000003','33333333-0000-0000-0000-000000000004']::uuid[],
  '{"prior":0.06,"learn":0.28,"slip":0.20,"guess":0.08}'::jsonb, 0.72)
ON CONFLICT DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('33333333-0000-0000-0000-000000000005', 'การแก้สมการกำลังสอง ax² + bx + c = 0', '["quadratic_solver"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO quiz_items (kc_id, template, answer_kind, answer_validator, difficulty) VALUES
('33333333-0000-0000-0000-000000000005',
 '{"question_template":"แก้สมการ x² + {a}x + {b} = 0","param_ranges":{"a":[-10,10],"b":[4,36]}}'::jsonb,
 'expression', '{"type":"sympy_expression","expression":"x**2 + a*x + b","solve_for":"x","param_names":["a","b"]}'::jsonb, 0.72)
ON CONFLICT DO NOTHING;

-- M3.6: ตรีโกณมิติ (prereq: M2.6)
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('33333333-0000-0000-0000-000000000006', 'M3.6', 'ตรีโกณมิติเบื้องต้น', 'Introduction to Trigonometry',
  'อัตราส่วนตรีโกณมิติ sin cos tan', 9, ARRAY['22222222-0000-0000-0000-000000000006']::uuid[],
  '{"prior":0.08,"learn":0.22,"slip":0.15,"guess":0.12}'::jsonb, 0.60)
ON CONFLICT DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('33333333-0000-0000-0000-000000000006', 'sin θ, cos θ, tan θ ในรูปสามเหลี่ยมมุมฉาก', '["trig_explorer"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO quiz_items (kc_id, template, answer_kind, answer_validator, difficulty) VALUES
('33333333-0000-0000-0000-000000000006',
 '{"question_template":"หา sin θ เมื่อ a={a}, c={c} ในรูปสามเหลี่ยมมุมฉาก","param_ranges":{"a":[3,5],"c":[5,13]}}'::jsonb,
 'numeric', '{"type":"sympy_numeric","expression":"a/c","param_names":["a","c"]}'::jsonb, 0.60)
ON CONFLICT DO NOTHING;

-- M3.7: วงกลม (prereq: M2.5)
INSERT INTO knowledge_components (id, ipst_standard_code, name_th, name_en, description_th, grade_level, prerequisite_kc_ids, bkt_params, difficulty)
VALUES ('33333333-0000-0000-0000-000000000007', 'M3.7', 'วงกลม', 'Circles',
  'สมบัติของวงกลม เส้นรอบวง พื้นที่', 9, ARRAY['22222222-0000-0000-0000-000000000005']::uuid[],
  '{"prior":0.12,"learn":0.18,"slip":0.12,"guess":0.15}'::jsonb, 0.52)
ON CONFLICT DO NOTHING;

INSERT INTO lesson_templates (kc_id, body_md, widget_refs) VALUES
('33333333-0000-0000-0000-000000000007', 'สมบัติวงกลม ความยาวเส้นรอบวง พื้นที่', '["circle_explorer"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO quiz_items (kc_id, template, answer_kind, answer_validator, difficulty) VALUES
('33333333-0000-0000-0000-000000000007',
 '{"question_template":"หาพื้นที่วงกลมรัศมี r={r}","param_ranges":{"r":[1,10]}}'::jsonb,
 'numeric', '{"type":"sympy_numeric","expression":"pi*r**2","param_names":["r"]}'::jsonb, 0.52)
ON CONFLICT DO NOTHING;

COMMIT;