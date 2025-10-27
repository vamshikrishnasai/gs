// fake_data_injection.ino
// Arduino Uno - JSON packet generator with edge cases
// Prints only generated JSON packets to Serial

unsigned long serialCounter = 1;

String floatToStr(float v) {
  // Return float with 4 decimal places
  return String(v, 4);
}

String makePacket(unsigned long s, bool omitRandomKeys = false) {
  // generate values
  int ppm = random(0, 501); // 0-500
  float temperature = random(-400, 860) / 10.0; // -40.0 to 86.0
  int ct = random(0, 1025);
  float pressure = random(9000, 11001) / 10.0; // 900.0 - 1100.0
  float altitude = random(-10000, 100001) / 10.0; // -1000.0 - 10000.0 roughly
  float latitude = random(-900000, 900001) / 10000.0; // -90.0000 to 90.0000
  float longitude = random(-1800000, 1800001) / 10000.0; // -180.0000 to 180.0000
  float rot_x = random(-36000, 36001) / 100.0; // -360.00 to 360.00
  float rot_y = random(-36000, 36001) / 100.0;
  float rot_z = random(-36000, 36001) / 100.0;
  float acc_x = random(-2000, 2001) / 100.0; // -20.00 to 20.00
  float acc_y = random(-2000, 2001) / 100.0;
  float acc_z = random(-2000, 2001) / 100.0;

  // Decide which keys to omit (if omitRandomKeys true)
  bool include_ppm = true;
  bool include_temperature = true;
  bool include_ct = true;
  bool include_pressure = true;
  bool include_altitude = true;
  bool include_latitude = true;
  bool include_longitude = true;
  bool include_rotation = true;
  bool include_acceleration = true;

  if (omitRandomKeys) {
    // For missing-key packets, randomly omit between 1 and 4 keys
    int omitCount = random(1, 5);
    for (int i = 0; i < omitCount; ++i) {
      int pick = random(9);
      switch (pick) {
        case 0: include_ppm = false; break;
        case 1: include_temperature = false; break;
        case 2: include_ct = false; break;
        case 3: include_pressure = false; break;
        case 4: include_altitude = false; break;
        case 5: include_latitude = false; break;
        case 6: include_longitude = false; break;
        case 7: include_rotation = false; break;
        case 8: include_acceleration = false; break;
      }
    }
  }

  // Build JSON string manually, adding commas only where appropriate
  String j = "{";
  // serial is always included
  j += "\"serial\": ";
  j += String(s);

  if (include_ppm) { j += ",\"ppm\": "; j += String(ppm); }
  if (include_temperature) { j += ",\"temperature\": "; j += floatToStr(temperature); }
  if (include_ct) { j += ",\"ct\": "; j += String(ct); }
  if (include_pressure) { j += ",\"pressure\": "; j += floatToStr(pressure); }
  if (include_altitude) { j += ",\"altitude\": "; j += floatToStr(altitude); }
  if (include_latitude) { j += ",\"latitude\": "; j += floatToStr(latitude); }
  if (include_longitude) { j += ",\"longitude\": "; j += floatToStr(longitude); }

  if (include_rotation) {
    j += ",\"rotation\":{";
    j += "\"x\": "; j += floatToStr(rot_x); j += ",";
    j += "\"y\": "; j += floatToStr(rot_y); j += ",";
    j += "\"z\": "; j += floatToStr(rot_z);
    j += "}";
  }

  if (include_acceleration) {
    j += ",\"acceleration\":{";
    j += "\"x\": "; j += floatToStr(acc_x); j += ",";
    j += "\"y\": "; j += floatToStr(acc_y); j += ",";
    j += "\"z\": "; j += floatToStr(acc_z);
    j += "}";
  }

  j += "}";
  return j;
}

void setup() {
  Serial.begin(115200);
  // Use floating analog noise to seed RNG
  randomSeed(analogRead(A0) + micros());
}

void loop() {
  // Decide event type
  // probabilities (out of 100):
  // merge: 10, skip: 10, missing_keys: 15, normal: rest
  int r = random(100);
  if (r < 10) {
    // Merge: produce two consecutive packets printed back-to-back (no separator)
    String p1 = makePacket(serialCounter++);
    String p2 = makePacket(serialCounter++);
    Serial.print(p1); // no newline
    Serial.print(p2); // immediately following -> merged packets
    Serial.println(); // terminate the merged output line
  } else if (r < 20) {
    // Skip: increment counter but do not print (simulate lost packet)
    serialCounter++; // skipped packet not printed
    // Then produce and print next normal packet
    String pkt = makePacket(serialCounter++);
    Serial.println(pkt);
  } else if (r < 35) {
    // Missing keys: omit some keys randomly
    String pkt = makePacket(serialCounter++, true);
    Serial.println(pkt);
  } else {
    // Normal packet
    String pkt = makePacket(serialCounter++);
    Serial.println(pkt);
  }

  // Random delay between packets (simulate real flow)
  delay(random(300, 1200));
}
