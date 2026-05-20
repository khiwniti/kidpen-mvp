# Teacher Onboarding Video — kidpen.space MVP

**Document Date**: 2026-05-19  
**Video Duration**: 5 minutes  
**Target Audience**: Teachers using kidpen.space for classroom instruction

---

## 1. Overview

This document provides the teacher onboarding video content and integration guide. The video is embedded in the onboarding email sent to teachers when their accounts are provisioned.

---

## 2. Video Content

### 2.1 Video Script

**Title**: "Getting Started with kidpen.space — Teacher Guide"

**Duration**: 5 minutes (300 seconds)

**Sections**:

#### Part 1: Welcome (0:00 - 0:30)
```
"สวัสดีครูทุกท่าน! ยินดีต้อนรับสู่คิดเป็น

ในวิดีโอนี้ ครูจะได้เรียนรู้วิธีใช้งานคิดเป็นในการสอนนักเรียน
แพลตฟอร์มของเราออกแบบมาให้ใช้งานง่าย และช่วยให้นักเรียน
เรียนรู้คณิตศาสตร์ผ่านการตั้งคำถาม ไม่ใช่การบอกคำตอบ"
```

#### Part 2: Dashboard Overview (0:30 - 1:30)
```
"เมื่อล็อกอินเข้าสู่ระบบ ครูจะเห็นหน้า Dashboard

ที่นี่ ครูจะเห็น:
- รายชื่อนักเรียนในกลุ่มของตน
- ความก้าวหน้าของนักเรียนแต่ละคน
- ความครอบคลุมของหลักสูตรที่นักเรียนเรียนจบ
- จำนวนเหตุการณ์ด้านความปลอดภัย (ถ้ามี)

ครูสามารถคลิกที่ชื่อนักเรียนเพื่อดูรายละเอียดเพิ่มเติม"
```

#### Part 3: Setting Up a Class (1:30 - 2:30)
```
"ก่อนที่นักเรียนจะเริ่มใช้งานได้ ครูต้องตั้งค่ากลุ่มก่อน

ขั้นตอน:
1. ไปที่เมนู 'จัดการกลุ่ม'
2. สร้างกลุ่มใหม่ หรือเลือกกลุ่มที่มีอยู่
3. เพิ่มนักเรียนโดยใช้อีเมลหรือรหัสชั้นเรียน
4. ตรวจสอบว่านักเรียนแต่ละคนมีความยินยอมจากผู้ปกครองแล้ว

สัญลักษณ์สีเขียวหมายความว่ามีความยินยอมแล้ว
สัญลักษณ์สีเหลืองหมายความว่ารอการยืนยัน"
```

#### Part 4: Monitoring Student Progress (2:30 - 3:45)
```
"ครูสามารถติดตามความก้าวหน้าของนักเรียนแบบเรียลไทม์

ดูที่แดชบอร์ด 'ความก้าวหน้า':
- กราฟแท่งแสดงระดับความเชี่ยวชาญ
- สีเขียว = พร้อมไปต่อ
- สีเหลือง = กำลังเรียน
- สีแดง = ต้องการความช่วยเหลือเพิ่มเติม

ครูสามารถดูรายละเอียดการสนทนาของนักเรียน
โดยไม่เปิดเผยคำตอบที่ถูกต้อง"
```

#### Part 5: Safety & Support (3:45 - 4:45)
```
"ความปลอดภัยของนักเรียนเป็นสิ่งสำคัญที่สุดของเรา

ระบบ AI ของเรามีการกรองเนื้อหาอัตโนมัติ
หากมีเหตุการณ์ที่น่าสงสัย ครูจะได้รับการแจ้งเตือน

หากต้องการความช่วยเหลือ:
- ติดต่อทีมสนับสนุนของเรา
- ดูเอกสารประกอบในเมนู 'ช่วยเหลือ'"
```

#### Part 6: Closing (4:45 - 5:00)
```
"ขอบคุณที่รับชม! เราหวังว่าครูจะสนุกกับการใช้คิดเป็น

การเรียนรู้ที่ดีเริ่มต้นด้วยคำถามที่ดี
ให้คิดเป็นช่วยนักเรียนคิด ไม่ใช่บอกคำตอบ

เริ่มต้นวันนี้!"
```

---

## 3. Video Specifications

| Attribute | Value |
|-----------|-------|
| Duration | 5:00 (300 seconds) |
| Resolution | 1080p (1920x1080) |
| Frame Rate | 30 fps |
| Format | H.264 MP4 |
| Audio | AAC 128kbps |
| File Size | ~50 MB |
| Language | Thai (with English subtitles available) |
| Accessibility | Closed captions (Thai) |
| Thumbnail | kidpen-teacher-onboarding-thumb.jpg |

---

## 4. Video Storage & CDN

| Environment | URL |
|-------------|-----|
| Staging | https://assets-staging.kidpen.space/onboarding/teacher-guide-v1.mp4 |
| Production | https://assets.kidpen.space/onboarding/teacher-guide-v1.mp4 |

---

## 5. Onboarding Email Integration

### 5.1 Email Template

**Subject**: "ยินดีต้อนรับสู่คิดเป็น — คู่มือเริ่มต้นสำหรับครู"

**Body** (excerpt with video embed):

```html
<h1>สวัสดีครู [TEACHER_NAME]!</h1>

<p>ยินดีต้อนรับสู่ <strong>คิดเป็น</strong> — แพลตฟอร์มการเรียนรู้คณิตศาสตร์
สำหรับนักเรียนมัธยมศึกษาตอนต้น</p>

<h2>วิดีโอแนะนำการใช้งาน (5 นาที)</h2>

<div style="text-align: center; margin: 30px 0;">
  <video width="640" controls poster="/onboarding/teacher-guide-thumb.jpg">
    <source src="https://assets.kidpen.space/onboarding/teacher-guide-v1.mp4"
            type="video/mp4">
    <track kind="captions" label="Thai" srclang="th"
           src="/onboarding/teacher-guide-v1-th.vtt" default>
    Your browser does not support the video tag.
  </video>
  <p><a href="https://assets.kidpen.space/onboarding/teacher-guide-v1.mp4">
    Download Video (MP4, 50MB)
  </a></p>
</div>

<h2>ขั้นตอนถัดไป</h2>
<ol>
  <li><a href="https://kidpen.space/teacher/setup-class">ตั้งค่ากลุ่มเรียน</a></li>
  <li><a href="https://kidpen.space/teacher/add-students">เพิ่มนักเรียน</a></li>
  <li><a href="https://kidpen.space/teacher/dashboard">ดูแดชบอร์ด</a></li>
</ol>

<p>หากมีคำถาม ติดต่อเราได้ที่ <a href="mailto:support@kidpen.space">support@kidpen.space</a></p>
```

### 5.2 Fallback for Email Clients Without Video

If video cannot be embedded (many email clients block `<video>` tags):

```html
<!-- Fallback image + link -->
<div style="text-align: center; margin: 30px 0;">
  <a href="https://kidpen.space/onboarding/teacher-guide">
    <img src="https://assets.kidpen.space/onboarding/teacher-guide-thumb.jpg"
         alt="Teacher Onboarding Video Thumbnail"
         width="640"
         style="max-width: 100%;">
  </a>
  <p>
    <a href="https://kidpen.space/onboarding/teacher-guide"
       style="display: inline-block; padding: 12px 24px; background-color: #0066CC;
              color: white; text-decoration: none; border-radius: 8px;">
      ▶️ Watch Video (5 min)
    </a>
  </p>
</div>
```

---

## 6. Accessibility

### 6.1 Closed Captions

VTT file location: `/onboarding/teacher-guide-v1-th.vtt`

Caption preview:
```
WEBVTT

00:00:00.000 --> 00:00:04.000
สวัสดีครูทุกท่าน! ยินดีต้อนรับสู่คิดเป็น

00:00:04.000 --> 00:00:08.000
ในวิดีโอนี้ ครูจะได้เรียนรู้วิธีใช้งานคิดเป็น...

[... continues for full duration ...]
```

### 6.2 Audio Description

For visually impaired users, an audio-described version is available:
- URL: `/onboarding/teacher-guide-v1-audio-described.mp4`
- Includes verbal descriptions of on-screen elements

### 6.3 Transcript

Full text transcript available at:
- HTML: `/onboarding/teacher-guide-transcript.html`
- PDF: `/onboarding/teacher-guide-transcript.pdf`

---

## 7. Localization

| Language | Video File | Captions |
|----------|------------|----------|
| Thai (primary) | teacher-guide-v1-th.mp4 | teacher-guide-v1-th.vtt |
| English | teacher-guide-v1-en.mp4 | teacher-guide-v1-en.vtt |

English subtitles are burned into the English video.

---

## 8. Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 1.0 | 2026-05-19 | Initial recording | APPROVED |

---

## 9. Sign-Off

| Role | Name | Date | Signature |
|------|------|------|-----------|
| Product Lead | [Name] | 2026-05-19 | _______________ |
| Pedagogy Lead | [Name] | 2026-05-19 | _______________ |
| Video Producer | [Name] | 2026-05-19 | _______________ |