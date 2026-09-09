const motorNames = ['LF', 'RF', 'LB', 'RB'];

function setPill(element, text) {
  element.textContent = text || 'UNKNOWN';
  element.classList.remove('ok', 'bad', 'neutral');
  const normalized = (text || '').toUpperCase();
  if (normalized === 'OK' || normalized === 'READY') element.classList.add('ok');
  else if (normalized === 'UNKNOWN' || normalized === 'STALE') element.classList.add('neutral');
  else element.classList.add('bad');
}

function updateStatus(data) {
  const badge = document.getElementById('connectionBadge');
  const connectionText = document.getElementById('connectionText');

  badge.classList.remove('online', 'offline');
  badge.classList.add(data.connected ? 'online' : 'offline');
  connectionText.textContent = data.connected ? 'ROS connected' : 'Status stale / disconnected';

  const battery = Math.max(0, Math.min(100, Number(data.battery_percentage || 0)));
  document.getElementById('batteryValue').textContent = battery.toFixed(0);
  document.getElementById('batteryFill').style.width = `${battery}%`;
  document.getElementById('robotMode').textContent = data.robot_mode || '--';

  setPill(document.getElementById('imuStatus'), data.imu_status);
  setPill(document.getElementById('odomStatus'), data.odometry_status);

  const viewerMotorState = [];

  for (let i = 0; i < 4; i++) {
    const status = data.motor_status?.[i] || 'UNKNOWN';
    const enabled = Boolean(data.motor_enabled?.[i]);
    const statusEl = document.getElementById(`motor${i}`);
    statusEl.textContent = status;
    statusEl.style.color = status.toUpperCase() === 'OK' ? 'var(--accent)' : 'var(--danger)';
    document.getElementById(`motorEnable${i}`).textContent = enabled ? 'Enabled' : 'Disabled';

    viewerMotorState.push({ status, enabled });
  }

  const faultBox = document.getElementById('faultBox');
  if (data.emergency_stop) {
    faultBox.textContent = 'EMERGENCY STOP ACTIVE';
  } else if (data.fault_message) {
    faultBox.textContent = data.fault_message;
  } else {
    faultBox.textContent = 'No active faults';
  }

  // Optional 3D visualization hooks. If the viewer is not ready yet,
  // the next 500 ms status refresh will update it.
  if (window.phenobotViewer) {
    window.phenobotViewer.setMotorStates(viewerMotorState);
    window.phenobotViewer.setEmergencyStop(Boolean(data.emergency_stop));
  }
}

async function refreshStatus() {
  try {
    const response = await fetch('/api/status', { cache: 'no-store' });
    updateStatus(await response.json());
  } catch (error) {
    updateStatus({ connected: false });
  }
}

function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
}

async function postJson(url, body = {}) {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    toast(data.message || 'Command sent');
  } catch (error) {
    toast('Command failed');
  }
}

function setMotors(enable) {
  postJson('/api/motors', { enable });
}

function resetOdometry() {
  postJson('/api/reset_odometry');
}

function emergencyStop() {
  postJson('/api/emergency_stop');
}

function jog(direction) {
  const amount = Number(document.getElementById('jogAmount').value);
  postJson('/api/jog', { direction, amount });
}

refreshStatus();
setInterval(refreshStatus, 500);
