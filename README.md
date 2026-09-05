# PhenoBot_2026
This is the UGC approved project for an agricultural rover designed specifically for Bangladeshi terrain.

## Devcontainer Setup
Authorize local users to access the X11 server by running the following command on the host machine:

```bash
xhost +local:
```

Then open the container and run :

```bash
rosdep update
rosdep install --from-paths src --ignore-src --rosdistro jazzy -r -y
colcon build --symlink-install
source install/setup.bash
```

**N.B** Some packages may require reinstalling because the official ros image comes with preinstalled stale binaries that rosdep cannot update. To reinstall, run the following command with appropriate package name:

```bash
sudo apt-get update
sudo apt-get --reinstall \\
    ros-jazzy-<package_name>
```